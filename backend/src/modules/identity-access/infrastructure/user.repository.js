import prisma from "../../../config/prisma.js";

export const userRepository = {
    findByEmail(email) {
        return prisma.usuario.findUnique({ where: { email } });
    },

    findById(id) {
        return prisma.usuario.findUnique({ where: { id } });
    },

    async listActiveMemberships(userId) {
        const memberships = await prisma.usuarioSucursal.findMany({
            where: {
                usuarioId: userId,
                activo: true,
                sucursal: { is: { activa: true } },
            },
            select: {
                sucursalId: true,
                rol: true,
                sucursal: { select: { id: true, codigo: true, nombre: true } },
            },
            orderBy: { sucursalId: "asc" },
        });
        return memberships;
    },

    async findActiveMembership(userId, sucursalId) {
        return prisma.usuarioSucursal.findFirst({
            where: {
                usuarioId: userId,
                sucursalId,
                activo: true,
                usuario: { is: { activo: true } },
                sucursal: { is: { activa: true } },
            },
            select: {
                sucursalId: true,
                rol: true,
                sucursal: { select: { id: true, codigo: true, nombre: true } },
            },
        });
    },

    async findAuthorizationContext(userId, sucursalId) {
        const user = await prisma.usuario.findUnique({
            where: { id: userId },
            select: { id: true, nombre: true, email: true, activo: true },
        });
        if (!user) return null;

        const memberships = await this.listActiveMemberships(userId);
        const membership = sucursalId == null
            ? null
            : memberships.find((item) => item.sucursalId === sucursalId) ?? null;

        return { user, memberships, membership };
    },

    create(data) {
        return prisma.usuario.create({ data });
    },

    async assignMembership({ usuarioId, sucursalId, rol }) {
        return prisma.usuarioSucursal.upsert({
            where: { usuarioId_sucursalId: { usuarioId, sucursalId } },
            create: { usuarioId, sucursalId, rol, activo: true },
            update: { rol, activo: true },
            select: {
                sucursalId: true,
                rol: true,
                sucursal: { select: { id: true, codigo: true, nombre: true } },
            },
        });
    },

    createRefreshSession(data) {
        return prisma.refreshSession.create({ data });
    },

    async consumeRefreshSession({ id, userId }) {
        const result = await prisma.refreshSession.updateMany({
            where: { id, userId, revokedAt: null, expiresAt: { gt: new Date() } },
            data: { revokedAt: new Date() },
        });
        return result.count === 1;
    },
};
