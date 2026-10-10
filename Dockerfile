# Ticket Nde Biso — image de production (application compilée + serveur Node).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json .npmrc ./
RUN npm install --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
# Contrat de billetterie et accord de partenariat : affichés aux organisateurs (textes intégrés à l'application).
COPY docs/entreprise/CONTRAT-BILLETTERIE-ORGANISATEUR.md docs/entreprise/ACCORD-PARTENARIAT.md ./docs/entreprise/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
# Seule dépendance du serveur : le pilote MySQL (le reste n'utilise que Node).
RUN apk add --no-cache su-exec \
 && npm init -y >/dev/null \
 && npm install --no-audit --no-fund mysql2@^3.11.0 \
 && rm -f package.json package-lock.json \
 && mkdir -p /data && chown node:node /data
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
COPY --from=build /app/dist ./dist
COPY server ./server
COPY package.json ./
COPY deploy/entrypoint.sh /entrypoint.sh
RUN rm -rf server/tests && chmod +x /entrypoint.sh
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
# Démarre en utilisateur « node » (sans droits administrateur) après avoir préparé /data.
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", "server/index.mjs", "--production"]
