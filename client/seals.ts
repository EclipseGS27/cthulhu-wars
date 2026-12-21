import type {FactionId} from '../src/engine/data';
import {medal} from './insignia';
export const seal=(f:FactionId)=>`<span class="seal">${medal(f)}</span>`;
