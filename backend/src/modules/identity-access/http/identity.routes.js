import { Router } from "express";
import { createMembershipService } from "../application/membership.service.js";

export function createIdentityRoutes({ users, auth, requireActiveBranch, requireRoles }) {
    const router = Router();
    const memberships = createMembershipService(users);

    router.get("/me", (req, res) => {
        return res.json({
            user: { ...req.auth.user, sucursales: req.auth.sucursales },
            activeBranch: req.auth.sucursal,
        });
    });

    router.post("/active-branch", async (req, res) => {
        const result = await auth.activateBranch({
            ...req.body,
            userId: req.auth.user.id,
        });
        return res.json(result);
    });

    router.post("/memberships", requireActiveBranch, requireRoles("ADMINISTRADOR"), async (req, res) => {
        const result = await memberships.assign({
            targetUserId: req.body?.usuarioId,
            sucursalId: req.auth.sucursalId,
            rol: req.body?.rol,
        });
        return res.status(201).json({ membership: result });
    });

    return router;
}
