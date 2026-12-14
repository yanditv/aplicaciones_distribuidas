import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { once } from "node:events";
import { createServer } from "node:http";

process.env.JWT_SECRET ||= "test-only-secret-that-is-not-used-for-real-auth";

const { default: app } = await import("../src/app.js");
let server;
let baseUrl;

before(async () => {
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (!server) return;
    server.closeAllConnections();
    server.close();
    await once(server, "close");
});

describe("API HTTP", () => {
    it("responde el estado básico en la ruta raíz", async () => {
        const response = await fetch(`${baseUrl}/`);

        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            ok: true,
            message: "API Clínica funcionando",
        });
    });

    it("devuelve un error JSON consistente para rutas inexistentes", async () => {
        const response = await fetch(`${baseUrl}/ruta-inexistente`);

        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), {
            error: { code: "NOT_FOUND", message: "Recurso no encontrado" },
        });
    });

    it("rechaza JSON malformado con un error de cliente", async () => {
        const response = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{json-malformado",
        });

        assert.equal(response.status, 400);
        assert.deepEqual(await response.json(), {
            error: { code: "INVALID_REQUEST", message: "La solicitud no es válida" },
        });
    });

    it("rechaza una ruta protegida sin token", async () => {
        const response = await fetch(`${baseUrl}/api/usuarios/me`);

        assert.equal(response.status, 401);
        assert.deepEqual(await response.json(), {
            error: { code: "UNAUTHORIZED", message: "Se requiere un token Bearer" },
        });
    });

    it("rechaza tokens de acceso con emisor no confiable", async () => {
        const token = jwt.sign({
            sub: "1",
            email: "ana@example.com",
            type: "access",
            iss: "attacker",
            aud: "clinic-clients",
        }, process.env.JWT_SECRET, { algorithm: "HS256" });
        const response = await fetch(`${baseUrl}/api/v1/identity/me`, {
            headers: { authorization: `Bearer ${token}` },
        });

        assert.equal(response.status, 401);
        assert.equal((await response.json()).error.code, "UNAUTHORIZED");
    });

    it("no acepta un refresh token como token de acceso", async () => {
        const token = jwt.sign({
            sub: "1",
            email: "ana@example.com",
            type: "refresh",
            iss: "clinic-backend",
            aud: "clinic-clients",
        }, process.env.JWT_SECRET, { algorithm: "HS256" });
        const response = await fetch(`${baseUrl}/api/v1/identity/me`, {
            headers: { authorization: `Bearer ${token}` },
        });

        assert.equal(response.status, 401);
        assert.equal((await response.json()).error.code, "UNAUTHORIZED");
    });

    it("valida el cuerpo de inicio de sesión antes de consultar la base", async () => {
        const response = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
        });

        assert.equal(response.status, 400);
        assert.deepEqual(await response.json(), {
            error: { code: "INVALID_INPUT", message: "email y password son requeridos" },
        });
    });

    it("expone la ruta versionada de autenticación", async () => {
        const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
        });

        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "INVALID_INPUT");
    });

    it("conserva el alias de autenticación usado por el cliente existente", async () => {
        const response = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
        });

        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "INVALID_INPUT");
    });
});
