// the app shell: main menu, or the game screen with the map filling everything

import { useGameStore } from "./store";
import { MainMenu } from "./MainMenu";
import { GameScreen } from "./GameScreen";

export function App() {
  const hasGame = useGameStore((s) => s.game !== null);
  return hasGame ? <GameScreen /> : <MainMenu />;
}
