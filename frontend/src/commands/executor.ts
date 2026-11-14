import { z } from 'zod'
import type { CosmicActions } from '../store/types'
import { useCosmicStore } from '../store/useCosmicStore'
import { commandSchema, type Command } from './schema'

export type ExecuteResult =
  | { ok: true; command: Command }
  | { ok: false; error: string; input: unknown }

type CommandTarget = Pick<
  CosmicActions,
  'focusBody' | 'compareBodies' | 'openPanel' | 'showDataset' | 'showAnalysis'
>

/** Doğrulanmış komutu store aksiyonuna çevirir. */
function dispatch(command: Command, actions: CommandTarget): void {
  switch (command.action) {
    case 'focus_planet':
      actions.focusBody(command.target)
      return
    case 'compare_bodies':
      actions.compareBodies(command.targets)
      return
    case 'open_panel':
      actions.openPanel(command.panel)
      return
    case 'show_dataset':
      // Not: veri setinin gerçekten var olup olmadığı veri katmanı gelince
      // (Faz 2/4) kontrol edilecek; şimdilik yalnızca kimlik biçimi doğrulanır.
      actions.showDataset(command.id)
      return
    case 'show_analysis':
      actions.showAnalysis(command.site, command.compareSite, command.variable)
      return
    default: {
      const unreachable: never = command
      throw new Error(`Tanımsız komut: ${JSON.stringify(unreachable)}`)
    }
  }
}

/**
 * Güvenilmeyen bir girdiyi (LLM çıktısı) doğrular ve geçerliyse çalıştırır.
 * Şemaya uymayan girdi reddedilir ve store'a hiç dokunulmaz.
 */
export function executeCommand(
  input: unknown,
  actions: CommandTarget = useCosmicStore.getState(),
): ExecuteResult {
  const parsed = commandSchema.safeParse(input)
  if (!parsed.success) {
    const error = z.prettifyError(parsed.error)
    console.warn('[commands] Geçersiz komut reddedildi:', error, input)
    return { ok: false, error, input }
  }
  dispatch(parsed.data, actions)
  return { ok: true, command: parsed.data }
}

/** Bir komut listesini sırayla çalıştırır; geçersiz olanlar atlanır, diğerleri etkilenmez. */
export function executeCommands(
  inputs: unknown,
  actions: CommandTarget = useCosmicStore.getState(),
): ExecuteResult[] {
  if (!Array.isArray(inputs)) {
    return [{ ok: false, error: 'Komut listesi bir dizi olmalı', input: inputs }]
  }
  return inputs.map((input) => executeCommand(input, actions))
}
