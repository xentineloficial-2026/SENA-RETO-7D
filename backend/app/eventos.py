"""Difusión de cambios en tiempo real para el modo local (Server-Sent Events).

Con Supabase configurado, el frontend recibe los cambios por Supabase Realtime (postgres_changes)
y este módulo no se usa. Sin Supabase, la API publica aquí cada cambio y el endpoint
`GET /api/eventos` lo envía a los navegadores conectados. El payload imita al de Supabase:
{"table": "actividades", "eventType": "INSERT", "id": 12}.

Limitación: la difusión es en memoria, válida para un solo proceso de la API.
"""

import asyncio
import threading
from datetime import datetime, timezone


class Difusor:
    def __init__(self) -> None:
        self._suscriptores: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()
        self._lock = threading.Lock()

    def suscribir(self) -> asyncio.Queue:
        cola: asyncio.Queue = asyncio.Queue(maxsize=200)
        with self._lock:
            self._suscriptores.add((asyncio.get_running_loop(), cola))
        return cola

    def cancelar(self, cola: asyncio.Queue) -> None:
        with self._lock:
            self._suscriptores = {s for s in self._suscriptores if s[1] is not cola}

    @property
    def conectados(self) -> int:
        return len(self._suscriptores)

    def publicar(self, tabla: str, tipo: str, id_: int | str | None = None) -> None:
        """Seguro de llamar desde cualquier hilo (los endpoints síncronos corren en un pool)."""
        evento = {"table": tabla, "eventType": tipo, "id": id_, "commit_timestamp": datetime.now(timezone.utc).isoformat()}
        with self._lock:
            suscriptores = list(self._suscriptores)
        for loop, cola in suscriptores:
            try:
                loop.call_soon_threadsafe(_encolar, cola, evento)
            except RuntimeError:  # el loop ya cerró
                self.cancelar(cola)


def _encolar(cola: asyncio.Queue, evento: dict) -> None:
    if cola.full():  # un cliente lento no debe frenar a los demás: se descarta el evento más viejo
        cola.get_nowait()
    cola.put_nowait(evento)


difusor = Difusor()
