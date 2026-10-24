const registry = new Map();
const list = [];

export function register(command) {
  if (!command?.name || typeof command.run !== 'function') {
    throw new Error('Comando inválido');
  }

  list.push(command);
  for (const name of [command.name, ...(command.aliases || [])]) {
    registry.set(name.toLowerCase(), command);
  }
}

export function findCommand(name) {
  return registry.get(String(name || '').toLowerCase()) || null;
}

export function allCommands() {
  return [...list];
}
