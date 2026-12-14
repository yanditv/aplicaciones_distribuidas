FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY prisma ./prisma
# ponytail: npm install porque package-lock.json está en .gitignore; usar npm ci si se versiona el lockfile
RUN npm install
COPY . .
USER node
EXPOSE 3000
# ponytail: migrar al arrancar vale con una sola instancia; con varias, mover a un paso de CI/CD
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
