import { register, findCommand, allCommands } from './registry.js';
import {
  stickerCommand,
  sticker2Command,
  circleCommand,
  takeCommand,
  toimgCommand,
  togifCommand,
  tovideoCommand,
} from './sticker.js';
import {
  ttpCommand,
  stextCommand,
  bratCommand,
  attpCommand,
  smemeCommand,
} from './text.js';
import { emojiCommand, emojimixCommand } from './emoji.js';
import { qcCommand } from './quote.js';
import { setpackCommand, setauthorCommand, settingsCommand, autostickerCommand } from './settings.js';
import { helpCommand, pingCommand, statusCommand, idCommand, delCommand, surlCommand } from './tools.js';

const commands = [
  stickerCommand,
  sticker2Command,
  circleCommand,
  takeCommand,
  toimgCommand,
  togifCommand,
  tovideoCommand,
  emojiCommand,
  emojimixCommand,
  surlCommand,
  ttpCommand,
  stextCommand,
  bratCommand,
  attpCommand,
  smemeCommand,
  qcCommand,
  setpackCommand,
  setauthorCommand,
  settingsCommand,
  autostickerCommand,
  helpCommand,
  pingCommand,
  statusCommand,
  idCommand,
  delCommand,
];

for (const command of commands) register(command);

export { findCommand, allCommands };
