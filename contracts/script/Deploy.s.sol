// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {FreezeGame} from "../src/FreezeGame.sol";

/// forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --account freeze-relayer --broadcast
/// RELAYER defaults to the broadcasting account.
contract Deploy is Script {
    function run() external returns (FreezeGame game) {
        require(block.chainid == 84532 || block.chainid == 31337, "Base Sepolia or local only");
        vm.startBroadcast();
        address relayer = vm.envOr("RELAYER", msg.sender);
        game = new FreezeGame(relayer);
        vm.stopBroadcast();
        console.log("FreezeGame", address(game));
        console.log("relayer", relayer);
    }
}
