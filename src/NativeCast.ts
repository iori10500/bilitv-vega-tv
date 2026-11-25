import type {KeplerTurboModule} from '@amazon-devices/keplerscript-turbomodule-api';
import {TurboModuleRegistry} from '@amazon-devices/keplerscript-turbomodule-api';
export interface Spec extends KeplerTurboModule {
  start(): string;
  stop(): void;
  poll(): string;
  sendUdp(ip: string, port: number, data: string): boolean;
  sendTcp(id: number, hex: string, finish: boolean): boolean;
  closePeer(id: number): void;
}
export default TurboModuleRegistry.getEnforcing<Spec>('Cast');
