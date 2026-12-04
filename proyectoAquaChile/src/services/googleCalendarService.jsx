// Datos de prueba para agendar la entrevista
export const agendaFake = {
  nombre: "Alexis Mansilla",
  fecha: "2026-11-24",
  hora: "15:00",
};

// Evento en el formato ISO 8601 que exige Google Calendar
const eventoCalendar = {
  summary: `Entrevista AquaChile — ${agendaFake.nombre}`,
  description: `Cita agendada para ${agendaFake.nombre} el ${agendaFake.fecha} a las ${agendaFake.hora}.`,
  start: {
    dateTime: `${agendaFake.fecha}T${agendaFake.hora}:00-03:00`,
    timeZone: "America/Santiago",
  },
  end: {
    dateTime: `${agendaFake.fecha}T16:00:00-03:00`,
    timeZone: "America/Santiago",
  },
};

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || "primary";
const ACCESS_TOKEN = process.env.GOOGLE_ACCESS_TOKEN;

// Crea el evento y retorna { data } si resulta o { error } si falla, igual que resendService
export async function agendarCita() {
  const response = await fetch(
    `/gcal-api/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventoCalendar),
    }
  );
  const payload = await response.json();
  if (!response.ok) return { error: payload.error };
  return { data: payload };
}
