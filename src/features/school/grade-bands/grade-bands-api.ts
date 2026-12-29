import { api, type ApiClient } from '@/lib/api/client';
import type { GradeBand, GradeBandFields } from './types';

/** The fields as GRD-02 and GRD-03 take them; an empty grade point or description is `empty`. */
function body<T>(fields: GradeBandFields, empty: T) {
  const point = fields.gradePoint.trim();
  return {
    name: fields.name.trim(),
    minPercentage: Number(fields.minPercentage),
    maxPercentage: Number(fields.maxPercentage),
    gradePoint: point ? Number(point) : empty,
    description: fields.description.trim() || empty,
  };
}

/** GRD-01 to GRD-04. */
export function createGradeBandsApi(client: ApiClient = api) {
  const one = (id: string) => `grade-bands/${encodeURIComponent(id)}`;
  return {
    /** The active bands, the highest first. */
    list: (institutionId: string) => client.data<GradeBand[]>('grade-bands', { query: { institutionId } }),
    create: (institutionId: string, fields: GradeBandFields) =>
      // What a new band has none of is left out.
      client.data<GradeBand>('grade-bands', {
        method: 'POST',
        body: { institutionId, ...body(fields, undefined) },
      }),
    update: (band: GradeBand, fields: GradeBandFields) =>
      // `null` clears what was there.
      client.data<GradeBand>(one(band.id), {
        method: 'PATCH',
        body: { version: band.version, ...body(fields, null) },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const gradeBandsApi = createGradeBandsApi();
