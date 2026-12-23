const maxInteger = 2147483647;

function readNumber(formData: FormData, name: string): number | null {
  const value = String(formData.get(name) ?? "").trim();
  return value === "" ? null : Number(value);
}

function readTime(
  formData: FormData,
  prefix: string,
  label: string,
  options: { hours?: boolean; required?: boolean; zeroMeansEmpty?: boolean } = {}
): number | null {
  const hours = options.hours ? readNumber(formData, `${prefix}.hours`) : null;
  const minutes = readNumber(formData, `${prefix}.minutes`);
  const seconds = readNumber(formData, `${prefix}.seconds`);

  if (hours === null && minutes === null && seconds === null) {
    if (options.required) throw new Error(`${label}: enter a duration.`);
    return null;
  }

  for (const value of [hours, minutes, seconds]) {
    if (value !== null && (!Number.isInteger(value) || value < 0)) {
      throw new Error(`${label}: use non-negative whole numbers.`);
    }
  }

  if ((seconds ?? 0) > 59 || (options.hours && (minutes ?? 0) > 59)) {
    throw new Error(`${label}: seconds must be 0–59${options.hours ? ", and minutes must be 0–59" : ""}.`);
  }

  const total = (hours ?? 0) * 3600 + (minutes ?? 0) * 60 + (seconds ?? 0);

  if (total === 0 && options.zeroMeansEmpty) return null;
  if (total <= 0 || total > maxInteger) {
    throw new Error(`${label}: enter a positive time no greater than ${maxInteger} seconds.`);
  }

  return total;
}

// Convert the form's familiar units into the API's seconds and metres.
export function readWorkoutSteps(formData: FormData, stepIds: number[]) {
  return stepIds.map((stepId, index) => {
    const prefix = `steps.${stepId}`;
    const label = `Step ${index + 1}`;
    const distanceKm = readNumber(formData, `${prefix}.distanceKm`);
    const repetitions = readNumber(formData, `${prefix}.repetitions`) ?? 1;

    if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > maxInteger) {
      throw new Error(`${label}: repetitions must be a positive whole number.`);
    }

    let distanceMeters: number | null = null;
    if (distanceKm !== null) {
      distanceMeters = Math.round(distanceKm * 1000);
      if (
        !Number.isFinite(distanceKm) ||
        distanceMeters < 1 ||
        distanceMeters > maxInteger ||
        Math.abs(distanceKm * 1000 - distanceMeters) > 0.000001
      ) {
        throw new Error(`${label}: enter a positive distance in km with up to 3 decimal places.`);
      }
    }

    return {
      durationSeconds: distanceMeters === null
        ? readTime(formData, `${prefix}.duration`, `${label} duration`, { hours: true, required: true })
        : null,
      distanceMeters,
      targetPaceSecondsPerKm: readTime(formData, `${prefix}.pace`, `${label} target pace`),
      repetitions,
      recoverySeconds: repetitions > 1
        ? readTime(formData, `${prefix}.recovery`, `${label} recovery`, { zeroMeansEmpty: true })
        : null,
      restAfterSeconds: readTime(formData, `${prefix}.restAfter`, `${label} rest`, { zeroMeansEmpty: true }),
    };
  });
}
