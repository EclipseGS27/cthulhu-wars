import {rolldown} from 'rolldown';
const bundle = await rolldown({input:'server/index.js',platform:'neutral'});
await bundle.write({file:'dist/server/index.js',format:'esm'});
