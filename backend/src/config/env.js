import "dotenv/config";

function required(name) {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`Falta la variable de entorno requerida: ${name}`);
    }
    return value;
}

export function loadEnv() {
    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("PORT debe ser un número entero entre 1 y 65535");
    }

    return Object.freeze({
        PORT: port,
        DATABASE_URL: required("DATABASE_URL"),
        JWT_SECRET: required("JWT_SECRET"),
        JWT_REFRESH_SECRET: required("JWT_REFRESH_SECRET"),
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "15m",
        JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
    });
}
