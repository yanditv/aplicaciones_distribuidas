const ROLES = new Set(["ADMINISTRADOR", "RECEPCIONISTA", "ESPECIALISTA"]);

function fail(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    throw error;
}

export function createMembershipService(users) {
    return {
        async assign({ targetUserId, sucursalId, rol } = {}) {
            if (!Number.isSafeInteger(targetUserId) || targetUserId < 1
                || !Number.isSafeInteger(sucursalId) || sucursalId < 1
                || !ROLES.has(rol)) {
                fail(400, "INVALID_INPUT", "usuarioId, sucursalId y un rol válido son requeridos");
            }

            const target = await users.findById(targetUserId);
            if (!target) fail(404, "NOT_FOUND", "Usuario no encontrado");
            if (!target.activo) fail(409, "CONFLICT", "No se puede asignar acceso a un usuario inactivo");

            const membership = await users.assignMembership({
                usuarioId: targetUserId,
                sucursalId,
                rol,
            });

            return {
                usuarioId: targetUserId,
                sucursalId: membership.sucursalId,
                rol: membership.rol,
                sucursal: membership.sucursal,
            };
        },
    };
}
