# Site + API numa imagem só (Railway usa este Dockerfile automaticamente).
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY server ./server
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/gj ./server

FROM gcr.io/distroless/static-debian12
WORKDIR /app
COPY --from=build /out/gj /app/gj
# --chmod: alguns arquivos vêm só com leitura do dono; o servidor roda sem root
COPY --chmod=0755 site /app/site
ENV SITE_DIR=/app/site
USER nonroot
CMD ["/app/gj"]
