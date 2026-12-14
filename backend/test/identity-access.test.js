import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createMembershipService } from "../src/modules/identity-access/application/membership.service.js";
import { createIdentityMiddleware } from "../src/modules/identity-access/http/auth.middleware.js";

const ACCESS_SECRET = "identity-access-middleware-test-secret";
process.env.JWT_SECRET = ACCESS_SECRET;

function createAccessToken({ userId = 12, sucursalId = null } = {}) {
    return jwt.sign({
        sub: String(userId),
        email: "specialist@example.com",
        type: "access",
        iss: "clinic-backend",
        aud: "clinic-clients",
        sucursalId,
    }, ACCESS_SECRET, { algorithm: "HS256", expiresIn: "5m" });
}

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        },
    };
}

async function invoke(middleware, req = {}) {
    const res = responseRecorder();
    const request = { headers: {}, ...req };
    let nextCalled = false;
    let nextError;
    await middleware(request, res, (error) => {
        nextCalled = true;
        nextError = error;
    });
    return { res, nextCalled, nextError, req: request };
}

function createUsers({ active = true, role = "ESPECIALISTA", member = true } = {}) {
    const membership = member
        ? {
            sucursalId: 2,
            rol: role,
            sucursal: { id: 2, codigo: "norte", nombre: "Sucursal Norte" },
        }
        : null;

    return {
        async findAuthorizationContext(userId, sucursalId) {
            return {
                user: { id: userId, nombre: "Ana", email: "specialist@example.com", activo: active },
                memberships: membership ? [membership] : [],
                membership: sucursalId == null ? null : membership,
            };
        },
    };
}

describe("autorización por usuario, rol y sucursal", () => {
    it("carga el rol y la sucursal actuales desde persistencia, no desde el JWT", async () => {
        const middleware = createIdentityMiddleware(createUsers({ role: "RECEPCIONISTA" }));
        const req = { headers: { authorization: `Bearer ${createAccessToken({ sucursalId: 2 })}` } };
        const result = await invoke(middleware.authenticateToken, req);

        assert.equal(result.nextCalled, true);
        assert.equal(result.req.auth.rol, "RECEPCIONISTA");
        assert.equal(result.req.auth.sucursalId, 2);
        assert.equal(result.req.auth.sucursales[0].codigo, "norte");
    });

    it("deniega una membresía revocada aunque el JWT siga vigente", async () => {
        const middleware = createIdentityMiddleware(createUsers({ member: false }));
        const result = await invoke(middleware.authenticateToken, {
            headers: { authorization: `Bearer ${createAccessToken({ sucursalId: 2 })}` },
        });

        assert.equal(result.res.statusCode, 403);
        assert.equal(result.res.body.error.code, "FORBIDDEN");
    });

    it("deniega usuarios desactivados aunque el JWT siga vigente", async () => {
        const middleware = createIdentityMiddleware(createUsers({ active: false }));
        const result = await invoke(middleware.authenticateToken, {
            headers: { authorization: `Bearer ${createAccessToken({ sucursalId: 2 })}` },
        });

        assert.equal(result.res.statusCode, 401);
        assert.equal(result.res.body.error.code, "UNAUTHORIZED");
    });

    it("requiere una sucursal activa para rutas operativas", async () => {
        const middleware = createIdentityMiddleware(createUsers());
        const req = { auth: { sucursalId: null } };
        const result = await invoke(middleware.requireActiveBranch, req);

        assert.equal(result.res.statusCode, 403);
        assert.equal(result.res.body.error.code, "BRANCH_CONTEXT_REQUIRED");
    });

    it("aplica autorización por rol y rechaza especialistas en rutas administrativas", async () => {
        const middleware = createIdentityMiddleware(createUsers());
        const allowed = await invoke(middleware.requireRoles("ADMINISTRADOR"), {
            auth: { rol: "ESPECIALISTA" },
        });
        const denied = await invoke(middleware.requireRoles("ESPECIALISTA"), {
            auth: { rol: "ESPECIALISTA" },
        });

        assert.equal(allowed.res.statusCode, 403);
        assert.equal(denied.nextCalled, true);
    });
});

describe("asignación de membresías", () => {
    it("asigna un rol permitido dentro de la sucursal indicada", async () => {
        const assignments = [];
        const service = createMembershipService({
            async findById(id) { return { id, activo: true }; },
            async assignMembership(input) {
                assignments.push(input);
                return {
                    sucursalId: input.sucursalId,
                    rol: input.rol,
                    sucursal: { id: input.sucursalId, codigo: "norte", nombre: "Sucursal Norte" },
                };
            },
        });
        const result = await service.assign({ targetUserId: 8, sucursalId: 2, rol: "ESPECIALISTA" });

        assert.deepEqual(assignments, [{ usuarioId: 8, sucursalId: 2, rol: "ESPECIALISTA" }]);
        assert.equal(result.rol, "ESPECIALISTA");
    });

    it("rechaza roles desconocidos antes de persistir", async () => {
        let assigned = false;
        const service = createMembershipService({
            async findById() { return { id: 8, activo: true }; },
            async assignMembership() { assigned = true; },
        });

        await assert.rejects(service.assign({ targetUserId: 8, sucursalId: 2, rol: "SUPERADMIN" }), (error) => {
            assert.equal(error.status, 400);
            assert.equal(error.code, "INVALID_INPUT");
            return true;
        });
        assert.equal(assigned, false);
    });

    it("no concede acceso a cuentas inexistentes o inactivas", async () => {
        const service = createMembershipService({
            async findById(id) { return id === 8 ? { id, activo: false } : null; },
            async assignMembership() { assert.fail("No debe asignar la membresía"); },
        });

        await assert.rejects(service.assign({ targetUserId: 7, sucursalId: 2, rol: "ESPECIALISTA" }), { status: 404 });
        await assert.rejects(service.assign({ targetUserId: 8, sucursalId: 2, rol: "ESPECIALISTA" }), { status: 409 });
    });
});
