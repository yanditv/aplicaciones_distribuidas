CREATE TYPE "RolUsuario" AS ENUM ('ADMINISTRADOR', 'RECEPCIONISTA', 'ESPECIALISTA');

CREATE TABLE "sucursales" (
    "id" SERIAL NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sucursales_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "usuarios_sucursales" (
    "usuarioId" INTEGER NOT NULL,
    "sucursalId" INTEGER NOT NULL,
    "rol" "RolUsuario" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_sucursales_pkey" PRIMARY KEY ("usuarioId", "sucursalId")
);

CREATE UNIQUE INDEX "sucursales_codigo_key" ON "sucursales"("codigo");
CREATE INDEX "usuarios_sucursales_sucursalId_activo_idx" ON "usuarios_sucursales"("sucursalId", "activo");

ALTER TABLE "usuarios_sucursales"
ADD CONSTRAINT "usuarios_sucursales_usuarioId_fkey"
FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "usuarios_sucursales"
ADD CONSTRAINT "usuarios_sucursales_sucursalId_fkey"
FOREIGN KEY ("sucursalId") REFERENCES "sucursales"("id") ON DELETE CASCADE ON UPDATE CASCADE;
