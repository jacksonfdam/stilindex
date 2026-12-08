import type { Category } from '@stilindex/core';

/** An image for a try-on call: a link the provider fetches, or a file to upload first. */
export type ImageRef = { kind: 'url'; url: string } | { kind: 'blob'; blob: Blob; name: string };

export type TryOnStep = 'upload' | 'look' | 'model';

export type TryOnErrorCode =
  | 'unauthorized'
  | 'no-credit'
  | 'rejected'
  | 'unreachable-image'
  | 'timeout'
  | 'bad-answer'
  | 'network'
  | 'local-missing'
  | 'local-memory'
  | 'busy';

/** A try-on step failed. `message` is written for the user and never contains the key. */
export class TryOnError extends Error {
  constructor(
    readonly step: TryOnStep,
    readonly code: TryOnErrorCode,
    message: string,
    readonly pieceTitle?: string,
  ) {
    super(message);
    this.name = 'TryOnError';
  }
}

export interface LookPieceInput {
  image: ImageRef;
  category: Category;
  title: string;
}

/** A service that dresses a person in a look, and optionally turns the result into a 3D model. */
export interface TryOnProvider {
  id: string;
  dressFullLook(input: { person: ImageRef; pieces: LookPieceInput[]; endpoint: string; signal?: AbortSignal }): Promise<{ imageUrl: string }>;
  /** The image is a link fal.ai can fetch, or (for an image made on this computer) a file to upload first. */
  toModel(input: { image: ImageRef; signal?: AbortSignal }): Promise<{ glbUrl: string }>;
  /** What one run of a step is expected to cost, in US dollars. */
  estimateCostUSD(step: 'look' | 'model', endpoint?: string): number;
}
