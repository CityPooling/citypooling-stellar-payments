/**
 * Política de calificación: el pasajero puntúa el viaje (1 a 5 estrellas). Una
 * buena calificación aprueba el hito y libera los fondos al conductor. Una
 * calificación baja puede, opcionalmente, abrir una disputa en vez de liberar
 * (la resuelve CityPooling).
 *
 * Es política pura y determinística, sin efectos, así que es trivial de testear
 * y la pueden reusar tanto las pantallas como los servicios.
 */

export type RatingDecisionKind = "release" | "dispute";

export interface RatingDecision {
  rating: number;
  decision: RatingDecisionKind;
  /** Pasos on-chain ordenados que corresponden a esta decisión. */
  steps: ("approve" | "release" | "dispute")[];
  reason: string;
}

export interface RatingPolicyOptions {
  /** Si es true, calificaciones <= lowRatingThreshold abren una disputa. */
  disputeOnLowRating?: boolean;
  /** Calificaciones en o por debajo de este valor se consideran "bajas". Default 2. */
  lowRatingThreshold?: number;
}

export const DEFAULT_LOW_RATING_THRESHOLD = 2;

export function decideRating(
  rating: number,
  options: RatingPolicyOptions = {},
): RatingDecision {
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new Error(`La calificación tiene que ser un número entre 1 y 5 (llegó ${rating})`);
  }
  const threshold = options.lowRatingThreshold ?? DEFAULT_LOW_RATING_THRESHOLD;
  const disputeOnLowRating = options.disputeOnLowRating ?? false;

  if (disputeOnLowRating && rating <= threshold) {
    return {
      rating,
      decision: "dispute",
      steps: ["dispute"],
      reason: `Calificación ${rating} <= ${threshold} con disputeOnLowRating activo: se abre una disputa para que la resuelva CityPooling en vez de liberar.`,
    };
  }

  return {
    rating,
    decision: "release",
    steps: ["approve", "release"],
    reason: `Calificación ${rating}: se aprueba el hito del viaje y se libera el USDC al conductor.`,
  };
}
