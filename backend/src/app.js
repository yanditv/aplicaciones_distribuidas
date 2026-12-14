import express from "express";
import cors from "cors";
import authRoutes from "./modules/identity-access/http/auth.routes.js";
import { createAuthService } from "./modules/identity-access/application/auth.service.js";
import { createIdentityMiddleware } from "./modules/identity-access/http/auth.middleware.js";
import { createIdentityRoutes } from "./modules/identity-access/http/identity.routes.js";
import { userRepository } from "./modules/identity-access/infrastructure/user.repository.js";
const app = express();
const auth = createIdentityMiddleware(userRepository);

app.use(cors());

app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
    res.json({ ok: true, message: "API Clínica funcionando" });
});

app.use("/api/v1/auth", authRoutes);
// Alias temporal: conservar la compatibilidad con el cliente existente.
app.use("/api/auth", authRoutes);

// Todas las rutas de la API agregadas debajo de este punto requieren JWT.
app.use("/api", auth.authenticateToken);
app.get("/api/usuarios/me", (req, res) => {
    res.json({ user: req.user });
});
app.use("/api/v1/identity", createIdentityRoutes({
    users: userRepository,
    auth: createAuthService(userRepository),
    requireActiveBranch: auth.requireActiveBranch,
    requireRoles: auth.requireRoles,
}));

app.use((req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Recurso no encontrado" } });
});

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500
        ? err.status
        : 500;
    const code = err.code || (status === 400 ? "INVALID_REQUEST" : "INTERNAL_ERROR");

    if (status === 500) console.error(err);

    return res.status(status).json({
        error: {
            code,
            message: status === 500 || !err.code
                ? status === 400 ? "La solicitud no es válida" : "Error interno del servidor"
                : err.message,
        },
    });
});

export default app;
