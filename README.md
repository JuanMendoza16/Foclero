# Foclero — Pizarra Colaborativa de Ideas

Aplicación web full-stack para sesiones de brainstorming y votación por fases entre docentes y estudiantes, desarrollada siguiendo Desarrollo Guiado por la Spec (`docs/SPEC.md` v1.0, `RN-01` a `RN-14`).

## Inicio rápido

1. Copiar `.env.example` a `.env` en `backend/` (y configurar `VITE_API_URL` en `frontend/`).
2. Ejecutar migraciones de PostgreSQL:
   ```bash
   cd backend && npm install && npm run migrate
   ```
3. Levantar backend y frontend en terminales separadas:
   ```bash
   cd backend && npm run dev
   cd frontend && npm run dev
   ```
4. Ejecutar las suites de pruebas:
   ```bash
   cd backend && npm test && npm run build
   cd frontend && npm test && npm run build
   ```

## Arquitectura y Documentación

| Documento | Contenido |
| --- | --- |
| `docs/SPEC.md` | Reglas de negocio (`RN-01`..`RN-14`) e historias de usuario (`HU-01`..`HU-06`). |
| `docs/PLAN.md` | Arquitectura en capas (`Controller → Service → Repository`), SQL, contratos REST y Supabase Storage. |
| `docs/TASKS.md` | Plan de tareas atómicas (`T-01`..`T-16`) y estado de avance. |
| `docs/decisiones.md` | Decisiones de producto (`DEC-01`..`DEC-07`). |
| `docs/preguntas.md` | Registro de preguntas resueltas y abiertas. |
| `.agents/agents/revisor.md` | Subagente auditor de solo lectura (`readonly: true`). |

## Despliegue recomendado

- **Base de datos:** Neon (PostgreSQL) ejecutando `backend/migrations/001_init.sql`.
- **Storage de imágenes:** Supabase Storage (bucket privado/público configurado vía `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_STORAGE_BUCKET`).
- **Backend:** Render (`npm run build && npm start` en `backend/`).
- **Frontend:** Vercel o Netlify (`npm run build` en `frontend/`).

## Colaboradores

- **Juan Mendoza**
- **Tobías Vera**
- **Joaquín Herreros**
- **Dante Battiato**
- **Fernando Faccini**
