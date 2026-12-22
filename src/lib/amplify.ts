import { Amplify } from 'aws-amplify';
import outputs from '../../amplify_outputs.json';

// Configured by whichever signed-in module loads first (api, media, AppLayout), never by the
// landing page or the demo, so they don't download or run Amplify.
Amplify.configure(outputs);
