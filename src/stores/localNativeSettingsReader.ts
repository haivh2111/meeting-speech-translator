/**
 * Local Native's stored settings, as the provider store holds them, for the native model store's pins.
 *
 * The native model store cannot import the provider store (the provider store loads the registry, which imports the
 * native model store), and the provider store must not import the native model store (it would pull the native model
 * client into the main chunk). So the provider store registers its reader here when it loads, as the registry
 * registers `presentProviders`, and the native model store reads it. Unregistered: no settings.
 */
let read: () => unknown = () => undefined;

export function registerLocalNativeSettingsReader(next: () => unknown): void {
  read = next;
}

export function readLocalNativeSettings(): unknown {
  return read();
}
