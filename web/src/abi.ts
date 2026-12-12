// Generated from contracts/out/FreezeGame.sol/FreezeGame.json. Do not edit.
export const freezeGameAbi = [
  {
    "type": "constructor",
    "inputs": [
      {
        "name": "relayer_",
        "type": "address",
        "internalType": "address"
      }
    ],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "BULLSEYE_BPS",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "uint32",
        "internalType": "uint32"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "COMMIT_DOMAIN",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MAX_ANSWER",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "int256",
        "internalType": "int256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MAX_POINTS",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "uint16",
        "internalType": "uint16"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MAX_PREDICTION_BPS",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "int32",
        "internalType": "int32"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "commitmentFor",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "predictionBps",
        "type": "int32",
        "internalType": "int32"
      },
      {
        "name": "salt",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "createRound",
    "inputs": [
      {
        "name": "p",
        "type": "tuple",
        "internalType": "struct FreezeGame.RoundParams",
        "components": [
          {
            "name": "sourceChainId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "sourceFeed",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "decimals",
            "type": "uint8",
            "internalType": "uint8"
          },
          {
            "name": "symbol",
            "type": "bytes16",
            "internalType": "bytes16"
          },
          {
            "name": "replay",
            "type": "bool",
            "internalType": "bool"
          },
          {
            "name": "anchor",
            "type": "tuple",
            "internalType": "struct FreezeGame.FeedPoint",
            "components": [
              {
                "name": "roundId",
                "type": "uint80",
                "internalType": "uint80"
              },
              {
                "name": "answer",
                "type": "int256",
                "internalType": "int256"
              },
              {
                "name": "startedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "updatedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "sourceBlock",
                "type": "uint64",
                "internalType": "uint64"
              }
            ]
          },
          {
            "name": "anchorEvidenceHash",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "commitDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "revealDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "resolveDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "freezeCutoff",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      }
    ],
    "outputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "expire",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "getEntry",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "internalType": "address"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct FreezeGame.Entry",
        "components": [
          {
            "name": "commitment",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "predictionBps",
            "type": "int32",
            "internalType": "int32"
          },
          {
            "name": "revealed",
            "type": "bool",
            "internalType": "bool"
          },
          {
            "name": "scored",
            "type": "bool",
            "internalType": "bool"
          },
          {
            "name": "points",
            "type": "uint16",
            "internalType": "uint16"
          }
        ]
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "getRound",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct FreezeGame.RoundParams",
        "components": [
          {
            "name": "sourceChainId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "sourceFeed",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "decimals",
            "type": "uint8",
            "internalType": "uint8"
          },
          {
            "name": "symbol",
            "type": "bytes16",
            "internalType": "bytes16"
          },
          {
            "name": "replay",
            "type": "bool",
            "internalType": "bool"
          },
          {
            "name": "anchor",
            "type": "tuple",
            "internalType": "struct FreezeGame.FeedPoint",
            "components": [
              {
                "name": "roundId",
                "type": "uint80",
                "internalType": "uint80"
              },
              {
                "name": "answer",
                "type": "int256",
                "internalType": "int256"
              },
              {
                "name": "startedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "updatedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "sourceBlock",
                "type": "uint64",
                "internalType": "uint64"
              }
            ]
          },
          {
            "name": "anchorEvidenceHash",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "commitDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "revealDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "resolveDeadline",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "freezeCutoff",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct FreezeGame.RoundState",
        "components": [
          {
            "name": "status",
            "type": "uint8",
            "internalType": "enum FreezeGame.Status"
          },
          {
            "name": "cancelReason",
            "type": "uint8",
            "internalType": "enum FreezeGame.CancelReason"
          },
          {
            "name": "actualBps",
            "type": "int32",
            "internalType": "int32"
          },
          {
            "name": "commits",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "reveals",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "thaw",
            "type": "tuple",
            "internalType": "struct FreezeGame.FeedPoint",
            "components": [
              {
                "name": "roundId",
                "type": "uint80",
                "internalType": "uint80"
              },
              {
                "name": "answer",
                "type": "int256",
                "internalType": "int256"
              },
              {
                "name": "startedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "updatedAt",
                "type": "uint64",
                "internalType": "uint64"
              },
              {
                "name": "sourceBlock",
                "type": "uint64",
                "internalType": "uint64"
              }
            ]
          },
          {
            "name": "thawEvidenceHash",
            "type": "bytes32",
            "internalType": "bytes32"
          }
        ]
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "liveGameForAnchor",
    "inputs": [
      {
        "name": "",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "pointsFor",
    "inputs": [
      {
        "name": "predictionBps",
        "type": "int32",
        "internalType": "int32"
      },
      {
        "name": "actualBps",
        "type": "int32",
        "internalType": "int32"
      }
    ],
    "outputs": [
      {
        "name": "errorBps",
        "type": "uint32",
        "internalType": "uint32"
      },
      {
        "name": "points",
        "type": "uint16",
        "internalType": "uint16"
      }
    ],
    "stateMutability": "pure"
  },
  {
    "type": "function",
    "name": "relayer",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "address",
        "internalType": "address"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "resolve",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "thaw",
        "type": "tuple",
        "internalType": "struct FreezeGame.FeedPoint",
        "components": [
          {
            "name": "roundId",
            "type": "uint80",
            "internalType": "uint80"
          },
          {
            "name": "answer",
            "type": "int256",
            "internalType": "int256"
          },
          {
            "name": "startedAt",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "updatedAt",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "sourceBlock",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "thawEvidenceHash",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "reveal",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "predictionBps",
        "type": "int32",
        "internalType": "int32"
      },
      {
        "name": "salt",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "roundCount",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "score",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "internalType": "address"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "seal",
    "inputs": [
      {
        "name": "id",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "commitment",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "stats",
    "inputs": [
      {
        "name": "",
        "type": "address",
        "internalType": "address"
      }
    ],
    "outputs": [
      {
        "name": "sealedCount",
        "type": "uint32",
        "internalType": "uint32"
      },
      {
        "name": "revealed",
        "type": "uint32",
        "internalType": "uint32"
      },
      {
        "name": "scored",
        "type": "uint32",
        "internalType": "uint32"
      },
      {
        "name": "bullseyes",
        "type": "uint32",
        "internalType": "uint32"
      },
      {
        "name": "totalPoints",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "event",
    "name": "Cancelled",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "reason",
        "type": "uint8",
        "indexed": false,
        "internalType": "enum FreezeGame.CancelReason"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "Resolved",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "thawRoundId",
        "type": "uint80",
        "indexed": false,
        "internalType": "uint80"
      },
      {
        "name": "thawAnswer",
        "type": "int256",
        "indexed": false,
        "internalType": "int256"
      },
      {
        "name": "thawStartedAt",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "thawUpdatedAt",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "thawSourceBlock",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "thawEvidenceHash",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      },
      {
        "name": "actualBps",
        "type": "int32",
        "indexed": false,
        "internalType": "int32"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "Revealed",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "predictionBps",
        "type": "int32",
        "indexed": false,
        "internalType": "int32"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "RoundCreated",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "symbol",
        "type": "bytes16",
        "indexed": false,
        "internalType": "bytes16"
      },
      {
        "name": "replay",
        "type": "bool",
        "indexed": false,
        "internalType": "bool"
      },
      {
        "name": "sourceChainId",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "sourceFeed",
        "type": "address",
        "indexed": false,
        "internalType": "address"
      },
      {
        "name": "decimals",
        "type": "uint8",
        "indexed": false,
        "internalType": "uint8"
      },
      {
        "name": "anchorRoundId",
        "type": "uint80",
        "indexed": false,
        "internalType": "uint80"
      },
      {
        "name": "anchorAnswer",
        "type": "int256",
        "indexed": false,
        "internalType": "int256"
      },
      {
        "name": "anchorUpdatedAt",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "anchorSourceBlock",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "anchorEvidenceHash",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      },
      {
        "name": "commitDeadline",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "revealDeadline",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "resolveDeadline",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "freezeCutoff",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "Scored",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "predictionBps",
        "type": "int32",
        "indexed": false,
        "internalType": "int32"
      },
      {
        "name": "errorBps",
        "type": "uint32",
        "indexed": false,
        "internalType": "uint32"
      },
      {
        "name": "points",
        "type": "uint16",
        "indexed": false,
        "internalType": "uint16"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "Sealed",
    "inputs": [
      {
        "name": "gameRoundId",
        "type": "uint256",
        "indexed": true,
        "internalType": "uint256"
      },
      {
        "name": "player",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "commitment",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      }
    ],
    "anonymous": false
  },
  {
    "type": "error",
    "name": "AlreadyRevealed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "AlreadyScored",
    "inputs": []
  },
  {
    "type": "error",
    "name": "AlreadySealed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "BadAnswer",
    "inputs": []
  },
  {
    "type": "error",
    "name": "BadParams",
    "inputs": [
      {
        "name": "why",
        "type": "string",
        "internalType": "string"
      }
    ]
  },
  {
    "type": "error",
    "name": "CommitClosed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "CommitmentMismatch",
    "inputs": []
  },
  {
    "type": "error",
    "name": "EmptyCommitment",
    "inputs": []
  },
  {
    "type": "error",
    "name": "NotExpired",
    "inputs": []
  },
  {
    "type": "error",
    "name": "NotFirstPostFreezeRound",
    "inputs": [
      {
        "name": "expected",
        "type": "uint80",
        "internalType": "uint80"
      },
      {
        "name": "got",
        "type": "uint80",
        "internalType": "uint80"
      }
    ]
  },
  {
    "type": "error",
    "name": "NotRelayer",
    "inputs": []
  },
  {
    "type": "error",
    "name": "NotRevealed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "NotSealed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "PredictionOutOfRange",
    "inputs": []
  },
  {
    "type": "error",
    "name": "ResolveClosed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "ResolveNotOpen",
    "inputs": []
  },
  {
    "type": "error",
    "name": "RevealClosed",
    "inputs": []
  },
  {
    "type": "error",
    "name": "RevealNotOpen",
    "inputs": []
  },
  {
    "type": "error",
    "name": "ThawFromFuture",
    "inputs": []
  },
  {
    "type": "error",
    "name": "ThawNotAfterAnchor",
    "inputs": []
  },
  {
    "type": "error",
    "name": "UnknownRound",
    "inputs": []
  },
  {
    "type": "error",
    "name": "WrongStatus",
    "inputs": [
      {
        "name": "status",
        "type": "uint8",
        "internalType": "enum FreezeGame.Status"
      }
    ]
  }
] as const;
