/**
 * Components package – several elements working together.
 * Knows the elements package only (never game or core).
 */
export { Component, defaultComponentContext, type ComponentContext, type Buildable } from './base/Component';
export { DECK_RANKS, deckCards, shuffle, type DeckKind } from './base/decks';

// Base building blocks shared with the packages above. The game package uses these
// instead of reaching into elements (it only ever creates components).
export { SignalBus, mergeConfig, cardCode, RANKS, SUITS } from '../elements';
export type { Signal, SignalMap, PayloadArgs, Settings, DeepPartial, CardData, Rank, Suit, SkinAsset, IconAsset, ButtonAssets, StateLook, TextInputLook, FontKind, PlayingCardAssets, PictureCardData, PictureCardAssets, BuildPadStatus } from '../elements';

export { RadioGroup, type RadioGroupConfig, type RadioGroupCommands, type RadioGroupOutput, type RadioOption } from './RadioGroup';
export { Stepper, type StepperConfig, type StepperCommands, type StepperOutput } from './Stepper';
export { VirtualKeyboard, type VirtualKeyboardConfig, type VirtualKeyboardCommands, type VirtualKeyboardOutput, type KeyboardLanguage } from './VirtualKeyboard';
export { Modal, type ModalConfig, type ModalCommands, type ModalOutput, type ModalButton } from './Modal';
export { Toaster, type ToasterConfig, type ToasterCommands, type ToasterOutput, type ToastRequest, type ToastType } from './Toaster';
export { ChatPanel, type ChatPanelConfig, type ChatPanelCommands, type ChatPanelOutput, type ChatMessage } from './ChatPanel';
export { Lobby, type LobbyConfig, type LobbyCommands, type LobbyOutput, type LobbyRoom } from './Lobby';
export { Hand, type HandConfig, type HandCommands, type HandOutput, type IncomingCard, type OutgoingCard } from './Hand';
export { PictureHand, type PictureHandConfig, type PictureHandCommands, type PictureHandOutput, type IncomingPictureCard, type OutgoingPictureCard } from './PictureHand';
export { PicturePile, type PicturePileConfig, type PicturePileCommands, type PicturePileOutput } from './PicturePile';
export { CardPile, shuffledDeck, type CardPileConfig, type CardPileCommands, type CardPileOutput } from './CardPile';
export { CardTable, type CardTableConfig, type CardTableCommands, type CardTableOutput } from './CardTable';
export { PlayerSeat, type PlayerSeatConfig, type PlayerSeatCommands, type PlayerSeatOutput } from './PlayerSeat';
export { ChipStack, type ChipStackConfig, type ChipStackCommands, type ChipStackOutput } from './ChipStack';
export { ScoreBoard, type ScoreBoardConfig, type ScoreBoardCommands, type ScoreBoardOutput } from './ScoreBoard';
export { ConnectionStatus, type ConnectionStatusConfig, type ConnectionStatusCommands, type ConnectionStatusOutput, type LinkState } from './ConnectionStatus';
export { ActionBar, type ActionBarConfig, type ActionBarCommands, type ActionBarOutput, type ActionBarItem } from './ActionBar';
export { Banner, type BannerConfig, type BannerCommands, type BannerOutput, type BannerMessage, type BannerTone } from './Banner';
export { Backdrop, type BackdropConfig, type BackdropCommands, type BackdropOutput } from './Backdrop';
export { Talon, type TalonConfig, type TalonCommands, type TalonOutput } from './Talon';
export { Picture, type PictureConfig, type PictureCommands, type PictureOutput } from './Picture';
export { Portrait, type PortraitConfig, type PortraitCommands, type PortraitOutput, type BubbleSide } from './Portrait';
export { CommunityCards, type CommunityCardsConfig, type CommunityCardsCommands, type CommunityCardsOutput } from './CommunityCards';
export { TrickArea, type TrickAreaConfig, type TrickAreaCommands, type TrickAreaOutput, type TrickSlot } from './TrickArea';
export { TeamScore, type TeamScoreConfig, type TeamScoreCommands, type TeamScoreOutput } from './TeamScore';
export { PathBoard, type PathBoardConfig, type PathBoardCommands, type PathBoardOutput, type PathPiece, type PathMove } from './PathBoard';
export { TileBoard, type TileBoardConfig, type TileBoardCommands, type TileBoardOutput, type BoardTile } from './TileBoard';
export { SolitaireTable, type SolitaireTableConfig, type SolitaireTableCommands, type SolitaireTableOutput, type SolitaireTableAssets, type SolitairePile, type SolitaireCard, type SolitaireSpot } from './SolitaireTable';
export { MeldRow, type MeldRowConfig, type MeldRowCommands, type MeldRowOutput, type MeldView } from './MeldRow';
export { ChessBoard, type ChessBoardConfig, type ChessBoardCommands, type ChessBoardOutput, type BoardPieces, type BoardMove } from './ChessBoard';
export { DrawRow, type DrawRowConfig, type DrawRowCommands, type DrawRowOutput } from './DrawRow';
export { CellGrid, type GridCage, type CellGridConfig, type CellGridCommands, type CellGridOutput, type GridCell, type CellIcon } from './CellGrid';
export { SlidingBoard, type SlidingBoardConfig, type SlidingBoardCommands, type SlidingBoardOutput } from './SlidingBoard';
export { GemBoard, type GemBoardConfig, type GemBoardCommands, type GemBoardOutput, type Gem, type GemStage } from './GemBoard';
export { MergeGrid, type MergeGridConfig, type MergeGridCommands, type MergeGridOutput, type MergeTile, type MergeMove, type SwipeDirection } from './MergeGrid';
export { LevelChain, type LevelChainConfig, type LevelChainCommands } from './LevelChain';
export { PairGrid, type PairGridConfig, type PairGridCommands, type PairGridOutput } from './PairGrid';
export { ShapeSorter, type ShapeSorterConfig, type ShapeSorterCommands, type ShapeSorterOutput, type ShapeKind, type SortSlot, type SortPiece } from './ShapeSorter';
export { BalloonSky, type BalloonSkyConfig, type BalloonSkyCommands, type BalloonSkyOutput, type BalloonLaunch, type BalloonGoal } from './BalloonSky';
export { LetterPicker, type LetterPickerConfig, type LetterPickerCommands, type LetterPickerOutput, type LetterState } from './LetterPicker';
export { Gallows, type GallowsConfig, type GallowsCommands, type GallowsOutput } from './Gallows';
export { StoneBoard, type StoneBoardConfig, type StoneBoardCommands, type StoneBoardOutput, type Stone } from './StoneBoard';
export { DropBoard, type DropBoardConfig, type DropBoardCommands, type DropBoardOutput } from './DropBoard';
export { DominoLine, type DominoLineConfig, type DominoLineCommands, type DominoLineOutput, type DominoPlaced, type DominoEnd } from './DominoLine';
export { DominoHand, type DominoHandConfig, type DominoHandCommands, type DominoHandOutput, type DominoInHand } from './DominoHand';
export { PegBoard, type PegBoardConfig, type PegBoardCommands, type PegBoardOutput, type PegPoint } from './PegBoard';
export { PointBoard, type PointBoardConfig, type PointBoardCommands, type PointBoardOutput, type PointPiece } from './PointBoard';
export { TrackBoard, type TrackBoardConfig, type TrackBoardCommands, type TrackBoardOutput, type TrackSpace } from './TrackBoard';
export { LetterGrid, type LetterGridConfig, type LetterGridCommands, type LetterGridOutput, type GridLetter } from './LetterGrid';
export { LetterRack, type LetterRackConfig, type LetterRackCommands, type LetterRackOutput, type RackLetter } from './LetterRack';
export { NonogramBoard, type NonogramBoardConfig, type NonogramBoardCommands, type NonogramBoardOutput, type NonogramMark } from './NonogramBoard';
export { RoomBoard, type RoomBoardConfig, type RoomBoardCommands, type RoomBoardOutput, type RoomDir } from './RoomBoard';
export { LineBoard, type LineBoardConfig, type LineBoardCommands, type LineBoardOutput } from './LineBoard';
export { MancalaBoard, type MancalaArt, type MancalaBoardConfig, type MancalaBoardCommands, type MancalaBoardOutput } from './MancalaBoard';
export { LadderBoard, type LadderBoardConfig, type LadderBoardCommands, type LadderBoardOutput, type LadderLink, type LadderPawn } from './LadderBoard';
export { DotsBoard, type DotsBoardConfig, type DotsBoardCommands, type DotsBoardOutput, type DotsState } from './DotsBoard';
export { TextPlate, type TextPlateConfig, type TextPlateCommands, type TextPlateOutput } from './TextPlate';
export { CapturedTray, type CapturedTrayConfig, type CapturedTrayCommands, type CapturedTrayOutput, type CapturedEntry } from './CapturedTray';
export { BackgammonBoard, type BackgammonBoardConfig, type BackgammonBoardCommands, type BackgammonBoardOutput, type BackgammonPosition, type BoardSpot } from './BackgammonBoard';
export { Dice, type DiceConfig, type DiceCommands, type DiceOutput } from './Dice';
export { BattleshipBoard, type BattleshipBoardConfig, type BattleshipBoardCommands, type BattleshipBoardOutput, type BoardShip, type BoardShot } from './BattleshipBoard';
export { PowerMeter, type PowerMeterConfig, type PowerMeterCommands, type PowerMeterOutput } from './PowerMeter';
export { PhysicsField, type PhysicsFieldConfig, type PhysicsFieldCommands, type PhysicsFieldOutput, type FieldBody, type FieldPose, type FieldShape, type FieldArea, type FieldTrim, type FieldDecor, type FieldBleed, type FieldGuide, type FieldPoint } from './PhysicsField';
export { AssociationGrid, type AssociationGridConfig, type AssociationGridCommands, type AssociationGridOutput, type GridReveal } from './AssociationGrid';
export { TextFields, type TextFieldsConfig, type TextFieldsCommands, type TextFieldsOutput, type TextField } from './TextFields';
export { DefenseField, type DefenseFieldConfig, type DefenseFieldCommands, type DefenseFieldOutput, type DefensePoint, type DefenseTowerView, type DefenseEnemyView, type DefenseUnitView, type DefenseSheet, type DefenseMotion } from './DefenseField';
export { DefenseHud, type DefenseHudConfig, type DefenseHudCommands, type DefenseHudOutput } from './DefenseHud';
export { DefenseShop, type DefenseShopConfig, type DefenseShopCommands, type DefenseShopOutput, type DefenseShopItem } from './DefenseShop';
export { TowerMenu, type TowerMenuConfig, type TowerMenuCommands, type TowerMenuOutput, type TowerMenuAction, type TowerMenuView } from './TowerMenu';
export { SlotReels, type SlotReelsConfig, type SlotReelsCommands, type SlotReelsOutput, type SlotWin } from './SlotReels';
export { SpinWheel, type SpinWheelConfig, type SpinWheelCommands, type SpinWheelOutput, type WheelSector } from './SpinWheel';
export { BetTable, type BetTableConfig, type BetTableCommands, type BetTableOutput, type BetSpot } from './BetTable';
export { NumberBoard, type NumberBoardConfig, type NumberBoardCommands, type NumberBoardOutput, type NumberState, type NumberBoardFrame } from './NumberBoard';
export { BallTray, type BallTrayConfig, type BallTrayCommands, type BallTrayOutput, type TrayBall } from './BallTray';
export { ScratchCard, type ScratchCardConfig, type ScratchCardCommands, type ScratchCardOutput, type ScratchSymbol } from './ScratchCard';
export { FlightSky, type FlightSkyConfig, type FlightSkyCommands, type FlightSkyOutput, type FlightPlane } from './FlightSky';
export { RosterPanel, type RosterPanelConfig, type RosterPanelCommands, type RosterPanelOutput, type RosterRow } from './RosterPanel';
