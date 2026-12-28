import {protectedAsset} from '../../../shared/dcg-portal-gate.js';
export const onRequest = context => protectedAsset(context,false);
