import type { CogImageMetadata } from './readCogMetadata'

export function selectOverview(
  images: CogImageMetadata[],
  targetResolutionInSourceUnits: number,
): CogImageMetadata {
  if (images.length === 0) {
    throw new Error('No COG images are available for overview selection')
  }

  let best = images[0]
  let bestScore = Number.POSITIVE_INFINITY

  for (const image of images) {
    const resolution = image.estimatedResolution[0]
    const score = Math.abs(Math.log(resolution / targetResolutionInSourceUnits))
    const isTie = score === bestScore
    const preferCoarserOnTie = isTie && resolution >= targetResolutionInSourceUnits

    if (score < bestScore || preferCoarserOnTie) {
      best = image
      bestScore = score
    }
  }

  return best
}
