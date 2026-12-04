# Use an official Node.js image
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY app/package*.json ./

# Install production dependencies
RUN npm ci --omit=dev

# Copy application files
COPY --chown=node:node app/server.js app/auth.js app/validation.js ./
COPY --chown=node:node app/public ./public

# Run as a non-root user
USER node

ENV NODE_ENV=production

# Application port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s \
  --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Start application
CMD ["node", "server.js"]
