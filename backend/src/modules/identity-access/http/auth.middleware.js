import jwt from "jsonwebtoken";
import { sendError } from "../../../utils/http-response.js";

const JWT_ISSUER = "clinic-backend";
const JWT_AUDIENCE = "clinic-clients";

function publicMembership(membership) {
    return {
        sucursalId: membership.sucursalId,
        codigo: membership.sucursal.codigo,
        nombre: membership.sucursal.nombre,
        rol: membership.rol,
    };
}

export function createIdentityMiddleware(users) {
    const authenticateToken = async (req, res, next) => {
        const accessSecret = process.env.JWT_SECRET;
        if (!accessSecret) return sendError(res, 500, "INTERNAL_ERROR", "Error interno del servidor");

        const authorization = req.headers.authorization;
        const [scheme, token] = authorization?.split(" ") ?? [];
        if (scheme !== "Bearer" || !token) {
            return sendError(res, 401, "UNAUTHORIZED", "Se requiere un token Bearer");
        }

        let payload;
        try {
            payload = jwt.verify(token, accessSecret, {
                algorithms: ["HS256"],
                issuer: JWT_ISSUER,
                audience: JWT_AUDIENCE,
            });
        } catch {
            return sendError(res, 401, "UNAUTHORIZED", "Token inválido o expirado");
        }

        if (payload.type !== "access" || typeof payload.sub !== "string"
            || !/^[1-9]\d*$/.test(payload.sub)) {
            return sendError(res, 401, "UNAUTHORIZED", "Token de acceso inválido");
        }
        const userId = Number(payload.sub);
        if (!Number.isSafeInteger(userId)) {
            return sendError(res, 401, "UNAUTHORIZED", "Token de acceso inválido");
        }
        const sucursalId = payload.sucursalId ?? null;
        if (sucursalId !== null && (!Number.isSafeInteger(sucursalId) || sucursalId < 1)) {
            return sendError(res, 401, "UNAUTHORIZED", "Contexto de sucursal inválido");
        }

        try {
            const context = await users.findAuthorizationContext(userId, sucursalId);
            if (!context || !context.user.activo) {
                return sendError(res, 401, "UNAUTHORIZED", "Usuario no autorizado");
            }
            if (sucursalId !== null && !context.membership) {
                return sendError(res, 403, "FORBIDDEN", "El acceso a la sucursal ya no está vigente");
            }

            req.auth = {
                user: {
                    id: context.user.id,
                    nombre: context.user.nombre,
                    email: context.user.email,
                },
                sucursales: context.memberships.map(publicMembership),
                sucursal: context.membership ? publicMembership(context.membership) : null,
                sucursalId: context.membership?.sucursalId ?? null,
                rol: context.membership?.rol ?? null,
            };
            req.user = { id: String(context.user.id), email: context.user.email };
            return next();
        } catch (error) {
            return next(error);
        }
    };

    const requireActiveBranch = (req, res, next) => {
        if (!req.auth?.sucursalId) {
            return sendError(res, 403, "BRANCH_CONTEXT_REQUIRED", "Selecciona una sucursal activa para esta operación");
        }
        return next();
    };

    const requireRoles = (...roles) => (req, res, next) => {
        if (!req.auth?.rol || !roles.includes(req.auth.rol)) {
            return sendError(res, 403, "FORBIDDEN", "No tienes permisos para realizar esta operación");
        }
        return next();
    };

    return { authenticateToken, requireActiveBranch, requireRoles };
}
