import "dotenv/config";

import { loadEnv } from "./config/env.js";
import app from "./app.js";
import prisma from "./config/prisma.js";

let env;

async function main() {
    try {
        env = loadEnv();
        await prisma.$connect();
        const server = app.listen(env.PORT, () => {
            console.log(`API de clínica escuchando en el puerto ${env.PORT}`);
        });

        const shutdown = async (signal) => {
            console.log(`Señal ${signal} recibida; cerrando el servidor`);
            server.close(async () => {
                await prisma.$disconnect();
                process.exit(0);
            });
        };

        process.once("SIGINT", () => shutdown("SIGINT"));
        process.once("SIGTERM", () => shutdown("SIGTERM"));
    } catch (error) {
        console.error(`No se pudo iniciar el backend: ${error.message}`);
        process.exit(1);
    }
}

main();
