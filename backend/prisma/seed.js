import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const nombre = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const codigo = process.env.BOOTSTRAP_BRANCH_CODE?.trim();
    const sucursalNombre = process.env.BOOTSTRAP_BRANCH_NAME?.trim();

    if (!email || !nombre || !password || !codigo || !sucursalNombre) {
        throw new Error("Configura las cinco variables BOOTSTRAP_* antes de ejecutar el seed");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || Buffer.byteLength(password, "utf8") > 72
        || [...password].length < 8) {
        throw new Error("Email o contraseña de bootstrap inválidos");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.$transaction(async (tx) => {
        const sucursal = await tx.sucursal.upsert({
            where: { codigo },
            create: { codigo, nombre: sucursalNombre },
            update: {},
        });
        if (!sucursal.activa) throw new Error("La sucursal de bootstrap está inactiva");

        let user = await tx.usuario.findUnique({ where: { email } });
        if (!user) {
            user = await tx.usuario.create({
                data: { nombre, email, password: passwordHash },
            });
        }
        if (!user.activo) throw new Error("La cuenta de bootstrap está inactiva");

        const existing = await tx.usuarioSucursal.findUnique({
            where: { usuarioId_sucursalId: { usuarioId: user.id, sucursalId: sucursal.id } },
        });
        if (existing && (existing.rol !== "ADMINISTRADOR" || !existing.activo)) {
            throw new Error("El usuario ya tiene una membresía incompatible con el rol de bootstrap");
        }
        if (!existing) {
            await tx.usuarioSucursal.create({
                data: { usuarioId: user.id, sucursalId: sucursal.id, rol: "ADMINISTRADOR" },
            });
        }
    });

    console.log("Sucursal y usuario administrador inicial verificados");
}

main()
    .catch((error) => {
        console.error(`No se pudo completar el seed: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(async () => prisma.$disconnect());
