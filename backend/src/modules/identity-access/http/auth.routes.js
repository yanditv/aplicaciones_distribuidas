import { Router } from "express";
import { createAuthService } from "../application/auth.service.js";
import { userRepository } from "../infrastructure/user.repository.js";

const router = Router();
const auth = createAuthService(userRepository);

router.post("/register", async (req, res) => {
    const result = await auth.register(req.body);
    return res.status(201).json(result);
});

router.post("/login", async (req, res) => {
    return res.json(await auth.login(req.body));
});

router.post("/refresh-token", async (req, res) => {
    return res.json(await auth.refresh(req.body));
});

// Compatibilidad temporal con clientes que usan el nombre anterior.
router.post("/refreshtoken", async (req, res) => {
    return res.json(await auth.refresh(req.body));
});

export default router;
