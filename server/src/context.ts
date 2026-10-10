import type { Config } from './config';
import type { PracticeServices } from './practice/services';

export interface AppContext {
  config: Config;
  services: PracticeServices;
}
