import { Amplify } from 'aws-amplify';
import outputs from '../../amplify_outputs.json';

// Imported first in main.tsx: api.ts creates its client at load time and needs this configured.
Amplify.configure(outputs);
