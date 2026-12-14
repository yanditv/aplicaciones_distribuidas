import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createAuthService } from "../src/modules/identity-access/application/auth.service.js";

const originalJwtSecret = process.env.JWT_SECRET;
const originalRefreshSecret = process.env.JWT_REFRESH_SECRET;
process.env.JWT_SECRET = "auth-service-unit-test-secret-which-is-long-enough";
process.env.JWT_REFRESH_SECRET = "refresh-token-unit-test-secret-which-is-different";

after(() => {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
    if (originalRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = originalRefreshSecret;
});

function createMemoryUsers() {
    const records = new Map();
    const sessions = new Map();
    const memberships = new Map();
    const branches = new Map([[7, { id: 7, codigo: "centro", nombre: "Sucursal Centro", activa: true }]]);
    let nextId = 1;

    function membershipFor(usuarioId, sucursalId) {
        const membership = memberships.get(`${usuarioId}:${sucursalId}`);
        const sucursal = branches.get(sucursalId);
        if (!membership?.activo || !sucursal?.activa) return null;
        return { sucursalId, rol: membership.rol, sucursal };
    }

    return {
        async findByEmail(email) {
            return records.get(email) ?? null;
        },
        async findById(id) {
            return [...records.values()].find((user) => user.id === id) ?? null;
        },
        async listActiveMemberships(userId) {
            return [...memberships.values()]
                .filter((item) => item.usuarioId === userId)
                .map((item) => membershipFor(userId, item.sucursalId))
                .filter(Boolean);
        },
        async findActiveMembership(userId, sucursalId) {
            return membershipFor(userId, sucursalId);
        },
        async assignMembership({ usuarioId, sucursalId, rol }) {
            memberships.set(`${usuarioId}:${sucursalId}`, { usuarioId, sucursalId, rol, activo: true });
            return membershipFor(usuarioId, sucursalId);
        },
        deactivateMembership(usuarioId, sucursalId) {
            const membership = memberships.get(`${usuarioId}:${sucursalId}`);
            if (membership) membership.activo = false;
        },
        async findAuthorizationContext(userId, sucursalId) {
            const user = await this.findById(userId);
            if (!user) return null;
            const list = await this.listActiveMemberships(userId);
            return {
                user,
                memberships: list,
                membership: sucursalId == null ? null : await this.findActiveMembership(userId, sucursalId),
            };
        },
        async create(data) {
            if (records.has(data.email)) {
                const error = new Error("Unique constraint failed");
                error.code = "P2002";
                throw error;
            }
            const user = { id: nextId++, activo: true, ...data };
            records.set(user.email, user);
            return user;
        },
        async createRefreshSession(session) {
            sessions.set(session.id, { ...session, revokedAt: null });
        },
        async consumeRefreshSession({ id, userId }) {
            const session = sessions.get(id);
            if (!session || session.userId !== userId || session.revokedAt
                || session.expiresAt <= new Date()) return false;
            session.revokedAt = new Date();
            return true;
        },
        records,
        sessions,
        memberships,
        branches,
    };
}

function makeService() {
    const users = createMemoryUsers();
    return { auth: createAuthService(users), users };
}

async function assertAuthError(promise, status, code) {
    await assert.rejects(promise, (error) => {
        assert.equal(error.status, status);
        assert.equal(error.code, code);
        return true;
    });
}

function signedRefreshToken(claims = {}, options = {}) {
    const now = Math.floor(Date.now() / 1000);
    return jwt.sign({
        sub: "1",
        type: "refresh",
        jti: "unregistered-session",
        iss: "clinic-backend",
        aud: "clinic-clients",
        iat: now,
        exp: now + 300,
        ...claims,
    }, options.secret || process.env.JWT_REFRESH_SECRET, {
        algorithm: options.algorithm || "HS256",
        noTimestamp: true,
    });
}

describe("casos de uso de autenticación", () => {
    describe("registro", () => {
        it("normaliza nombre y email, almacena hash y no devuelve secretos", async () => {
            const { auth, users } = makeService();
            const result = await auth.register({
                nombre: "  Ana Pérez  ",
                email: " ANA@EXAMPLE.COM ",
                password: "password-seguro",
            });
            const stored = await users.findByEmail("ana@example.com");

            assert.equal(result.user.nombre, "Ana Pérez");
            assert.equal(result.user.email, "ana@example.com");
            assert.equal("password" in result.user, false);
            assert.notEqual(stored.password, "password-seguro");
            assert.equal(await bcrypt.compare("password-seguro", stored.password), true);
            assert.equal(typeof result.accessToken, "string");
            assert.equal(typeof result.refreshToken, "string");
            assert.equal(users.sessions.size, 1);
        });

        const invalidInputs = [
            ["cuerpo nulo", null],
            ["arreglo JSON", []],
            ["datos ausentes", {}],
            ["email inválido", { nombre: "Ana", email: "no-es-email", password: "password-seguro" }],
            ["nombre excesivamente largo", { nombre: "A".repeat(121), email: "ana@example.com", password: "password-seguro" }],
            ["caracteres de control en nombre", { nombre: "Ana\u0000", email: "ana@example.com", password: "password-seguro" }],
            ["email excesivamente largo", { nombre: "Ana", email: `${"a".repeat(245)}@example.com`, password: "password-seguro" }],
            ["contraseña corta", { nombre: "Ana", email: "ana@example.com", password: "1234567" }],
            ["contraseña que supera 72 bytes UTF-8", { nombre: "Ana", email: "ana@example.com", password: "🔒".repeat(19) }],
        ];

        for (const [caseName, input] of invalidInputs) {
            it(`rechaza registro malicioso o inválido: ${caseName} antes de persistir`, async () => {
                const { auth, users } = makeService();
                await assertAuthError(auth.register(input), 400, "INVALID_INPUT");
                assert.equal(users.records.size, 0);
                assert.equal(users.sessions.size, 0);
            });
        }

        it("no permite elevar privilegios mediante propiedades adicionales", async () => {
            const { auth, users } = makeService();
            const result = await auth.register({
                nombre: "Ana",
                email: "ana@example.com",
                password: "password-seguro",
                role: "admin",
                activo: false,
                id: 999,
                permissions: ["*"],
            });
            const stored = await users.findByEmail("ana@example.com");

            assert.equal(result.user.id, 1);
            assert.equal(result.user.activo, true);
            assert.equal("role" in stored, false);
            assert.equal("permissions" in stored, false);
        });

        it("rechaza emails duplicados incluso ante una carrera de unicidad", async () => {
            const { auth } = makeService();
            const input = { nombre: "Ana", email: "ana@example.com", password: "password-seguro" };
            await auth.register(input);
            await assertAuthError(auth.register(input), 409, "CONFLICT");
        });
    });

    describe("inicio de sesión", () => {
        it("normaliza email y rechaza credenciales incorrectas con respuesta genérica", async () => {
            const { auth } = makeService();
            await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });

            await assertAuthError(
                auth.login({ email: " ANA@example.com ", password: "incorrecta" }),
                401,
                "UNAUTHORIZED",
            );
            await assertAuthError(auth.login({ email: "desconocido@example.com", password: "incorrecta" }), 401, "UNAUTHORIZED");
        });

        it("rechaza cuerpos inesperados y contraseñas enormes antes de consultar usuarios", async () => {
            const { auth, users } = makeService();
            await assertAuthError(auth.login(null), 400, "INVALID_INPUT");
            await assertAuthError(auth.login([]), 400, "INVALID_INPUT");
            await assertAuthError(auth.login({ email: "a@example.com", password: "x".repeat(73) }), 400, "INVALID_INPUT");
            assert.equal(users.records.size, 0);
        });

        it("devuelve solo las sucursales activas del usuario y no asigna roles al registrarse", async () => {
            const { auth, users } = makeService();
            const registered = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            assert.deepEqual(registered.user.sucursales, []);
            await users.assignMembership({ usuarioId: registered.user.id, sucursalId: 7, rol: "ESPECIALISTA" });

            const login = await auth.login({ email: "ana@example.com", password: "password-seguro" });
            assert.deepEqual(login.user.sucursales, [{
                sucursalId: 7,
                codigo: "centro",
                nombre: "Sucursal Centro",
                rol: "ESPECIALISTA",
            }]);
        });
    });

    describe("renovación de refresh tokens", () => {
        it("renueva tokens válidos y revoca el token anterior", async () => {
            const { auth, users } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            const renewed = await auth.refresh({ refreshToken: initial.refreshToken });
            const payload = jwt.verify(renewed.accessToken, process.env.JWT_SECRET, {
                algorithms: ["HS256"],
                issuer: "clinic-backend",
                audience: "clinic-clients",
            });

            assert.equal(payload.type, "access");
            assert.equal(payload.sub, String(initial.user.id));
            assert.notEqual(renewed.refreshToken, initial.refreshToken);
            await assertAuthError(auth.refresh({ refreshToken: initial.refreshToken }), 401, "UNAUTHORIZED");
            assert.equal(users.sessions.size, 2);
        });

        it("permite consumir un refresh token solo una vez incluso con solicitudes concurrentes", async () => {
            const { auth } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            const attempts = await Promise.allSettled([
                auth.refresh({ refreshToken: initial.refreshToken }),
                auth.refresh({ refreshToken: initial.refreshToken }),
            ]);

            assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
            assert.equal(attempts.filter((attempt) => attempt.status === "rejected").length, 1);
        });

        it("mantiene el contexto de sucursal al renovar el refresh token", async () => {
            const { auth, users } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            await users.assignMembership({ usuarioId: initial.user.id, sucursalId: 7, rol: "ESPECIALISTA" });
            const activated = await auth.activateBranch({
                userId: initial.user.id,
                sucursalId: 7,
                refreshToken: initial.refreshToken,
            });
            const refreshed = await auth.refresh({ refreshToken: activated.refreshToken });
            const payload = jwt.verify(refreshed.accessToken, process.env.JWT_SECRET);

            assert.equal(activated.activeBranch.rol, "ESPECIALISTA");
            assert.equal(payload.sucursalId, 7);
        });

        it("no activa una sucursal sin membresía y no consume el refresh token", async () => {
            const { auth } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });

            await assertAuthError(auth.activateBranch({
                userId: initial.user.id,
                sucursalId: 999,
                refreshToken: initial.refreshToken,
            }), 403, "FORBIDDEN");
            await auth.refresh({ refreshToken: initial.refreshToken });
        });

        it("rechaza renovar una sesión si revocaron la membresía de su sucursal", async () => {
            const { auth, users } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            await users.assignMembership({ usuarioId: initial.user.id, sucursalId: 7, rol: "ESPECIALISTA" });
            const activated = await auth.activateBranch({
                userId: initial.user.id,
                sucursalId: 7,
                refreshToken: initial.refreshToken,
            });
            users.deactivateMembership(initial.user.id, 7);

            await assertAuthError(auth.refresh({ refreshToken: activated.refreshToken }), 403, "FORBIDDEN");
        });

        const invalidTokens = [
            ["ausente", undefined, 400],
            ["cuerpo nulo", null, 400],
            ["arreglo en vez de objeto", [], 400],
            ["malformado", "no.es.jwt", 401],
            ["excesivamente largo", "x".repeat(4097), 400],
            ["firma manipulada", `${signedRefreshToken().slice(0, -1)}x`, 401],
            ["firmado con otro secreto", signedRefreshToken({}, { secret: "attacker-controlled-secret-value" }), 401],
            ["tipo access", jwt.sign({ sub: "1", type: "access" }, process.env.JWT_REFRESH_SECRET, { algorithm: "HS256" }), 401],
            ["subject no numérico", signedRefreshToken({ sub: "abc" }), 401],
            ["subject fuera de rango", signedRefreshToken({ sub: "999999999999999999999999" }), 401],
            ["sin identificador jti", signedRefreshToken({ jti: undefined }), 401],
            ["emisor incorrecto", signedRefreshToken({ iss: "attacker" }), 401],
            ["audiencia incorrecta", signedRefreshToken({ aud: "other-app" }), 401],
            ["algoritmo no permitido", signedRefreshToken({}, { algorithm: "HS512" }), 401],
            ["expirado", signedRefreshToken({ exp: Math.floor(Date.now() / 1000) - 60 }), 401],
        ];

        for (const [caseName, refreshToken, status] of invalidTokens) {
            it(`rechaza refresh token ${caseName}`, async () => {
                const { auth } = makeService();
                await assertAuthError(
                    auth.refresh({ refreshToken }),
                    status,
                    status === 400 ? "INVALID_INPUT" : "UNAUTHORIZED",
                );
            });
        }

        it("rechaza un token válido cuyo usuario está desactivado", async () => {
            const { auth, users } = makeService();
            const initial = await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });
            const user = await users.findByEmail("ana@example.com");
            user.activo = false;

            await assertAuthError(auth.refresh({ refreshToken: initial.refreshToken }), 401, "UNAUTHORIZED");
        });

        it("rechaza un refresh token firmado si no existe una sesión persistida", async () => {
            const { auth } = makeService();
            await auth.register({ nombre: "Ana", email: "ana@example.com", password: "password-seguro" });

            await assertAuthError(auth.refresh({ refreshToken: signedRefreshToken() }), 401, "UNAUTHORIZED");
        });
    });
});
