import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const JWT_ISSUER = "clinic-backend";
const JWT_AUDIENCE = "clinic-clients";
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_BYTES = 72;
const MAX_REFRESH_TOKEN_LENGTH = 4096;

function fail(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    throw error;
}

function publicUser(user) {
    return { id: user.id, nombre: user.nombre, email: user.email, activo: user.activo };
}

function isInputObject(input) {
    return input !== null && typeof input === "object" && !Array.isArray(input);
}

function createTokens(user, membership = null) {
    const accessSecret = process.env.JWT_SECRET;
    const refreshSecret = process.env.JWT_REFRESH_SECRET;
    const accessExpiresIn = process.env.JWT_EXPIRES_IN || "15m";
    const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || "7d";
    const claims = {
        sub: String(user.id),
        email: user.email,
        iss: JWT_ISSUER,
        aud: JWT_AUDIENCE,
        sucursalId: membership?.sucursalId ?? null,
    };

    const accessToken = jwt.sign({ ...claims, type: "access" }, accessSecret, {
            algorithm: "HS256",
            expiresIn: accessExpiresIn,
        });
    const refreshToken = jwt.sign({ ...claims, type: "refresh", jti: randomUUID() }, refreshSecret, {
            algorithm: "HS256",
            expiresIn: refreshExpiresIn,
        });
    const payload = jwt.decode(refreshToken);

    return {
        tokens: { accessToken, refreshToken, tokenType: "Bearer", expiresIn: accessExpiresIn },
        session: {
            id: payload.jti,
            userId: user.id,
            expiresAt: new Date(payload.exp * 1000),
        },
    };
}

async function issueTokens(user, users, membership = null) {
    const issued = createTokens(user, membership);
    await users.createRefreshSession(issued.session);
    return issued.tokens;
}

function verifyRefreshToken(refreshToken) {
    let payload;
    try {
        payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET, {
            algorithms: ["HS256"],
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
        });
    } catch {
        fail(401, "UNAUTHORIZED", "Refresh token inválido o expirado");
    }

    if (payload.type !== "refresh" || typeof payload.sub !== "string"
        || !/^[1-9]\d*$/.test(payload.sub) || !payload.jti) {
        fail(401, "UNAUTHORIZED", "Refresh token inválido");
    }

    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId < 1) {
        fail(401, "UNAUTHORIZED", "Refresh token inválido");
    }
    if (payload.sucursalId !== null && payload.sucursalId !== undefined
        && (!Number.isSafeInteger(payload.sucursalId) || payload.sucursalId < 1)) {
        fail(401, "UNAUTHORIZED", "Contexto de sucursal inválido");
    }

    return { ...payload, userId, sucursalId: payload.sucursalId ?? null };
}

function publicMembership(membership) {
    return {
        sucursalId: membership.sucursalId,
        codigo: membership.sucursal.codigo,
        nombre: membership.sucursal.nombre,
        rol: membership.rol,
    };
}

export function createAuthService(users) {
    return {
        async register(input = {}) {
            if (!isInputObject(input)) {
                fail(400, "INVALID_INPUT", "El cuerpo de registro debe ser un objeto JSON");
            }
            const nombre = typeof input.nombre === "string" ? input.nombre.trim() : "";
            const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
            const password = input.password;
            const nameLength = [...nombre].length;
            const passwordBytes = typeof password === "string" ? Buffer.byteLength(password, "utf8") : 0;

            if (!nombre || nameLength > MAX_NAME_LENGTH || /[\u0000-\u001f\u007f-\u009f]/u.test(nombre)) {
                fail(400, "INVALID_INPUT", "nombre es requerido y debe tener entre 1 y 120 caracteres válidos");
            }
            if (typeof password !== "string" || [...password].length < 8 || passwordBytes > MAX_PASSWORD_BYTES) {
                fail(400, "INVALID_INPUT", "password debe tener al menos 8 caracteres y no superar 72 bytes UTF-8");
            }
            if (email.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                fail(400, "INVALID_INPUT", "El email no es válido");
            }
            if (!process.env.JWT_SECRET) {
                fail(500, "INTERNAL_ERROR", "Error interno del servidor");
            }

            if (await users.findByEmail(email)) {
                fail(409, "CONFLICT", "El email ya está registrado");
            }

            try {
                const user = await users.create({
                    nombre,
                    email,
                    password: await bcrypt.hash(password, 12),
                });
                return { user: { ...publicUser(user), sucursales: [] }, ...await issueTokens(user, users) };
            } catch (error) {
                if (error.code === "P2002") {
                    fail(409, "CONFLICT", "El email ya está registrado");
                }
                throw error;
            }
        },

        async login(input = {}) {
            if (!isInputObject(input)) {
                fail(400, "INVALID_INPUT", "El cuerpo de inicio de sesión debe ser un objeto JSON");
            }
            const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
            const password = input.password;
            if (!email || email.length > MAX_EMAIL_LENGTH || typeof password !== "string"
                || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
                fail(400, "INVALID_INPUT", "email y password son requeridos");
            }

            const user = await users.findByEmail(email);
            if (!user || !user.activo || !(await bcrypt.compare(password, user.password))) {
                fail(401, "UNAUTHORIZED", "Credenciales inválidas");
            }
            if (!process.env.JWT_SECRET) {
                fail(500, "INTERNAL_ERROR", "Error interno del servidor");
            }

            const memberships = await users.listActiveMemberships(user.id);
            return {
                user: { ...publicUser(user), sucursales: memberships.map(publicMembership) },
                ...await issueTokens(user, users),
            };
        },

        async activateBranch({ userId, sucursalId, refreshToken } = {}) {
            if (!Number.isSafeInteger(userId) || userId < 1
                || !Number.isSafeInteger(sucursalId) || sucursalId < 1
                || typeof refreshToken !== "string" || !refreshToken
                || refreshToken.length > MAX_REFRESH_TOKEN_LENGTH) {
                fail(400, "INVALID_INPUT", "sucursalId y refreshToken válidos son requeridos");
            }

            const payload = verifyRefreshToken(refreshToken);
            if (payload.userId !== userId) {
                fail(401, "UNAUTHORIZED", "El refresh token no pertenece al usuario autenticado");
            }

            const user = await users.findById(userId);
            if (!user || !user.activo) {
                fail(401, "UNAUTHORIZED", "Usuario no autorizado");
            }
            const membership = await users.findActiveMembership(userId, sucursalId);
            if (!membership) {
                fail(403, "FORBIDDEN", "El usuario no tiene acceso a la sucursal solicitada");
            }

            const consumed = await users.consumeRefreshSession({ id: payload.jti, userId });
            if (!consumed) {
                fail(401, "UNAUTHORIZED", "Refresh token ya utilizado o revocado");
            }

            return {
                activeBranch: publicMembership(membership),
                ...await issueTokens(user, users, membership),
            };
        },

        async refresh(input = {}) {
            if (!isInputObject(input)) {
                fail(400, "INVALID_INPUT", "El cuerpo de renovación debe ser un objeto JSON");
            }
            const { refreshToken } = input;
            if (typeof refreshToken !== "string" || !refreshToken
                || refreshToken.length > MAX_REFRESH_TOKEN_LENGTH) {
                fail(400, "INVALID_INPUT", "refreshToken es requerido");
            }

            const payload = verifyRefreshToken(refreshToken);
            const { userId, sucursalId } = payload;
            const user = await users.findById(userId);
            if (!user || !user.activo) {
                fail(401, "UNAUTHORIZED", "Usuario no autorizado");
            }
            const membership = sucursalId == null
                ? null
                : await users.findActiveMembership(userId, sucursalId);
            if (sucursalId != null && !membership) {
                fail(403, "FORBIDDEN", "El acceso a la sucursal ya no está vigente");
            }
            const consumed = await users.consumeRefreshSession({ id: payload.jti, userId: user.id });
            if (!consumed) {
                fail(401, "UNAUTHORIZED", "Refresh token ya utilizado o revocado");
            }

            return issueTokens(user, users, membership);
        },
    };
}
