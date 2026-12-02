import { useStore } from './store';
import { MainMenu } from './screens/MainMenu';
import { Creator } from './screens/Creator';
import { GameScreen } from './screens/GameScreen';
import { Toasts } from './ui/common';
import { Recover } from './ui/Recover';
import { ArchiveOther, useArchiveScope } from './ui/ArchiveOther';

export function App() {
  const screen = useStore((s) => s.screen);
  // a career move swaps the whole parliament: remount the game so nothing holds the old seats
  const jur = useStore((s) => s.game?.settings.jurisdiction ?? 'federal');
  // another parliament's result open in the archive: nothing else is drawn while its tables are in place
  const other = useArchiveScope();
  if (screen === 'game' && other)
    return (
      <>
        <ArchiveOther />
        <Toasts />
      </>
    );
  return (
    <>
      {screen === 'menu' && <MainMenu />}
      {screen === 'creator' && <Creator />}
      {screen === 'game' && (
        <Recover key={jur}>
          <GameScreen />
        </Recover>
      )}
      <Toasts />
    </>
  );
}
