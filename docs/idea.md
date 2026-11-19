# Idea del Proyecto Final — Pizarra Colaborativa de Ideas (Generación T)

## 1. Descripción General
Aplicación web full-stack de pizarra colaborativa orientada a sesiones de estudio y brainstorming entre estudiantes y docentes. Permite subir "ideas" (texto, notas e imágenes), conectarlas semánticamente entre sí formando un grafo de conocimiento y votarlas dentro de ventanas de tiempo controladas.

## 2. Roles del Sistema
- **Docente / Moderador (`DOCENTE`):** Crea y configura pizarras, define fechas de cierre, gestiona transiciones de fase (`ABIERTA` → `VOTACIÓN` → `CERRADA`), destaca ideas y puede moderar/eliminar cualquier idea.
- **Estudiante (`ESTUDIANTE`):** Participa en pizarras activas, crea ideas con texto/imágenes, vincula ideas entre sí, edita/elimina únicamente sus propias ideas mientras la pizarra esté abierta y emite votos durante la fase de votación.

## 3. Funcionalidades Principales
1. **Gestión de Pizarras por Sesión:** Creación con título, descripción, fecha/hora de cierre (`closesAt`) y máquina de estados (`ABIERTA`, `VOTACIÓN`, `CERRADA`).
2. **Gestión de Ideas:** Creación, edición, eliminación y adjunto de imágenes validadas (MIME y tamaño máximo) almacenadas en storage externo.
3. **Vínculos Semánticos entre Ideas:** Conexiones tipadas (`APOYA`, `CONTRADICE`, `DEPENDE_DE`) con validación de integridad de grafo (sin auto-vínculos, sin duplicados y sin ciclos en `DEPENDE_DE`).
4. **Sistema de Votación:** Emisión y retiro de votos en fase `VOTACIÓN` con límite de 3 votos por estudiante por pizarra y restricción de auto-voto.
5. **Autenticación y Autorización:** Registro/login con JWT y control estricto de roles y propiedad (`401` vs `403`).

## 4. Stack Tecnológico Propuesto
- **Frontend:** React + TypeScript + Vite (despliegue en Netlify o Vercel).
- **Backend:** Node.js + Express + TypeScript con arquitectura en capas (`Controller → Service → Repository`) (despliegue en Render).
- **Base de Datos:** PostgreSQL (Neon) con migraciones versionadas y consultas parametrizadas.
- **Storage de Imágenes:** Cloudinary o Supabase Storage (evitando disco efímero).
- **Testing:** Vitest / Jest + Supertest + `Clock` inyectable para pruebas deterministas de tiempo.
