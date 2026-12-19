import { describe, expect, it } from 'vitest';
import { parseText } from './parser';

// Jueves 17 de diciembre de 2026
const TODAY = '2026-12-17';

describe('parseText', () => {
  it('interpreta el ejemplo de la especificación', () => {
    const r = parseText(
      'Mañana tengo que llevar a mi hijo al colegio a las 8:00, comprar alimentos, pagar la electricidad, asistir a una reunión a las 15:00 y hacer ejercicio',
      TODAY,
    );
    expect(r.map((d) => d.title)).toEqual([
      'Llevar a mi hijo al colegio',
      'Comprar alimentos',
      'Pagar la electricidad',
      'Asistir a una reunión',
      'Hacer ejercicio',
    ]);
    expect(r.every((d) => d.date === '2026-12-18')).toBe(true);
    expect(r[0].start_time).toBe('08:00');
    expect(r[3].start_time).toBe('15:00');
    expect(r[1].start_time).toBeNull();
    expect(r[0].category).toBe('Familia');
    expect(r[1].category).toBe('Compras y trámites');
    expect(r[2].category).toBe('Finanzas');
    expect(r[3].category).toBe('Trabajo');
    expect(r[4].category).toBe('Ejercicio y ocio');
    expect(r[3].kind).toBe('event');
    expect(r[3].duration_minutes).toBe(60);
    expect(r[4].duration_minutes).toBe(45);
  });

  it('no separa listas de cosas dentro de una misma actividad', () => {
    const r = parseText('comprar pan, leche y huevos', TODAY);
    expect(r).toHaveLength(1);
    expect(r[0].title).toBe('Comprar pan, leche y huevos');
    expect(r[0].date).toBe(TODAY);
  });

  it('pide hora para compromisos que la necesitan', () => {
    const r = parseText('el lunes reunión con el contador', TODAY);
    expect(r[0].date).toBe('2026-12-21');
    expect(r[0].needs_time).toBe(true);
    expect(r[0].title).toBe('Reunión con el contador');
  });

  it('entiende horas habladas y partes del día', () => {
    expect(parseText('pasado mañana dentista a las 4 de la tarde', TODAY)[0]).toMatchObject({
      date: '2026-12-19', start_time: '16:00', category: 'Salud',
    });
    expect(parseText('llamar a mamá a las 3', TODAY)[0].start_time).toBe('15:00');
    expect(parseText('caminar a las 7 de la mañana', TODAY)[0].start_time).toBe('07:00');
    expect(parseText('mañana en la tarde pagar la luz', TODAY)[0]).toMatchObject({
      date: '2026-12-18', start_time: null, part_of_day: 'tarde', title: 'Pagar la luz',
    });
    expect(parseText('reunión 15 hrs', TODAY)[0].start_time).toBe('15:00');
    expect(parseText('almuerzo con Carla al mediodía', TODAY)[0].start_time).toBe('12:00');
  });

  it('entiende fechas explícitas y relativas', () => {
    expect(parseText('cumpleaños de la Sofi el 3 de enero', TODAY)[0]).toMatchObject({
      date: '2027-01-03', kind: 'birthday', recurrence: 'yearly',
    });
    expect(parseText('renovar licencia 25/12', TODAY)[0].date).toBe('2026-12-25');
    expect(parseText('ordenar la bodega en 3 días', TODAY)[0].date).toBe('2026-12-20');
    expect(parseText('pagar el arriendo el 5', TODAY)[0].date).toBe('2027-01-05');
    expect(parseText('lavar el auto el fin de semana', TODAY)[0].date).toBe('2026-12-19');
    expect(parseText('ver a la abuela este jueves', TODAY)[0].date).toBe(TODAY);
    expect(parseText('ver a la abuela el próximo jueves', TODAY)[0].date).toBe('2026-12-24');
  });

  it('detecta repeticiones y prioridad', () => {
    expect(parseText('tomar la pastilla todos los días a las 9', TODAY)[0]).toMatchObject({
      recurrence: 'daily', start_time: '09:00', date: TODAY,
    });
    expect(parseText('clase de inglés todos los martes a las 19:00', TODAY)[0]).toMatchObject({
      recurrence: 'weekly', date: '2026-12-22', start_time: '19:00',
    });
    const urg = parseText('urgente: enviar la propuesta al cliente', TODAY)[0];
    expect(urg.priority).toBe(1);
    expect(urg.title).toBe('Enviar la propuesta al cliente');
  });

  it('mantiene la fecha del contexto entre actividades', () => {
    const r = parseText('el sábado limpiar el baño y regar las plantas. Hoy estudiar para la prueba', TODAY);
    expect(r.map((d) => [d.title, d.date])).toEqual([
      ['Limpiar el baño', '2026-12-19'],
      ['Regar las plantas', '2026-12-19'],
      ['Estudiar para la prueba', TODAY],
    ]);
  });

  it('acepta una frase por línea', () => {
    const r = parseText('Comprar regalo\nLlamar al banco\nRetirar el carnet', TODAY);
    expect(r).toHaveLength(3);
  });
});
