import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { Logger } from "../logger/Logger";
import { State } from "../data/State";

export class HostModule extends BaseModule {
    public readonly name = "Host";

    // Classes
    private AmongUsClient!: Il2Cpp.Class;
    private MeetingHud!: Il2Cpp.Class;
    private PlayerControl!: Il2Cpp.Class;
    private VoterState!: Il2Cpp.Class;

    private Joined!: Il2Cpp.ValueType;

    // Methods
    private PlayerControl_SetKillTimer!: Il2Cpp.Method;

    public init(): void {
        this.AmongUsClient = AssemblyHelper.AssemblyCSharp.class("AmongUsClient");
        this.MeetingHud = AssemblyHelper.AssemblyCSharp.class("MeetingHud");
        this.PlayerControl = AssemblyHelper.AssemblyCSharp.class("PlayerControl");
        this.VoterState = this.MeetingHud.nested("VoterState");

        // Nested enum
        const GameStates = AssemblyHelper.AssemblyCSharp.class("InnerNet.InnerNetClient").nested("GameStates");
        this.Joined = GameStates.field<Il2Cpp.ValueType>("Joined").value;

        this.PlayerControl_SetKillTimer = this.PlayerControl.method<void>("SetKillTimer");
    }

    public override initHooks(): void {
        const module = this;

        //@ts-ignore
        this.PlayerControl_SetKillTimer.implementation = function (time: number): void {
            if (!State.noKillCooldown) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
            if (amongUsClientInstance.isNull()) {
                Logger.warn(`[${module.name}::PlayerControl_SetKillTimer] AmongUsClient.Instance is null`);
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
            if (!amHost) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amOwner = this.method<boolean>("get_AmOwner").invoke();
            if (!amOwner) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            return this.method<void>("SetKillTimer").invoke(0);
        };
    }

    public forceStartGame(): void {
        const module = this;

        const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
        if (amongUsClientInstance.isNull()) {
            Logger.warn(`[${module.name}::forceStartGame] AmongUsClient.Instance is null`);
            return;
        }

        const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
        if (!amHost) {
            return;
        }

        const gameState = amongUsClientInstance.field<Il2Cpp.ValueType>("GameState").value;
        const gameStateValue = gameState.field<number>("value__").value;
        const joinedValue = module.Joined.field<number>("value__").value;
        if (!(gameStateValue == joinedValue)) {
            Logger.debug(`[${module.name}::forceStartGame] Not in lobby`);
            return;
        }

        amongUsClientInstance.method<void>("StartGame").invoke();
        Logger.debug(`[${module.name}::forceStartGame] Force started game`);
    }

    public skipMeeting(): void {
        const module = this;

        const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
        if (amongUsClientInstance.isNull()) {
            Logger.warn(`[${module.name}::skipMeeting] AmongUsClient.Instance is null`);
            return;
        }

        const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
        if (!amHost) {
            return;
        }

        const MeetingHudInstance = module.MeetingHud.field<Il2Cpp.Object>("Instance").value;
        if (MeetingHudInstance.isNull()) {
            Logger.debug(`[${module.name}::skipMeeting] Not in a meeting`);
            return;
        }

        const voterStates = Il2Cpp.array(module.VoterState, []);
        // private void RpcVotingComplete(VoterState[] states, NetworkedPlayerInfo exiled, bool tie, bool wasOverruled, ushort overruleNonce)
        MeetingHudInstance.method<void>("RpcVotingComplete").invoke(voterStates, NULL, false, false, 0);
        Logger.debug(`[${module.name}::skipMeeting] Skipped meeting`);
    }
}
