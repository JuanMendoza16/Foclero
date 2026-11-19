import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('Foclero Frontend (T-11..T-14)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders login form with accessible autofill attributes and logs in a DOCENTE', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({
            token: 'fake-jwt',
            user: {
              id: 'u-1',
              name: 'Prof. Laura',
              email: 'laura@foclero.edu',
              role: 'DOCENTE',
              createdAt: '2026-11-19T18:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u-1',
              name: 'Prof. Laura',
              email: 'laura@foclero.edu',
              role: 'DOCENTE',
              createdAt: '2026-11-19T18:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/boards')) {
        return new Response(JSON.stringify({ boards: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    render(<App />);

    const emailInput = screen.getByLabelText(/correo electrónico/i);
    const passwordInput = screen.getByLabelText(/contraseña/i);
    expect(emailInput).toHaveAttribute('autocomplete', 'username');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');

    fireEvent.change(emailInput, { target: { value: 'laura@foclero.edu' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    await waitFor(() => {
      expect(screen.getByText(/crear nueva pizarra/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/unirse con código/i)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('shows join form for ESTUDIANTE and voting controls in VOTACIÓN phase', async () => {
    localStorage.setItem('foclero_token', 'student-jwt');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u-est',
              name: 'Mateo',
              email: 'mateo@foclero.edu',
              role: 'ESTUDIANTE',
              createdAt: '2026-11-19T18:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/boards')) {
        return new Response(
          JSON.stringify({
            boards: [
              {
                id: 'b-1',
                title: 'Sesión 1',
                description: 'Debate',
                inviteCode: 'CODE1234',
                status: 'VOTACIÓN',
                closesAt: '2026-11-20T20:00:00.000Z',
                ownerId: 'u-doc',
                createdAt: '2026-11-19T18:00:00.000Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/boards/b-1')) {
        return new Response(
          JSON.stringify({
            board: {
              id: 'b-1',
              title: 'Sesión 1',
              description: 'Debate',
              inviteCode: 'CODE1234',
              status: 'VOTACIÓN',
              closesAt: '2026-11-20T20:00:00.000Z',
              ownerId: 'u-doc',
              createdAt: '2026-11-19T18:00:00.000Z',
            },
            ideas: [
              {
                id: 'i-own',
                boardId: 'b-1',
                authorId: 'u-est',
                content: 'Mi propia idea',
                imageUrl: null,
                isFeatured: false,
                createdAt: '2026-11-19T18:05:00.000Z',
                updatedAt: '2026-11-19T18:05:00.000Z',
              },
              {
                id: 'i-peer',
                boardId: 'b-1',
                authorId: 'u-other',
                content: 'Idea de compañero',
                imageUrl: null,
                isFeatured: true,
                createdAt: '2026-11-19T18:06:00.000Z',
                updatedAt: '2026-11-19T18:06:00.000Z',
              },
            ],
            links: [],
            votes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/unirse con código de invitación/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/crear nueva pizarra/i)).not.toBeInTheDocument();

    const openBtn = await screen.findByRole('button', { name: /abrir pizarra/i });
    fireEvent.click(openBtn);

    await waitFor(() => {
      expect(screen.getByText(/votos activos usados:/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /idea propia/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^votar$/i })).toBeEnabled();
  });
});
