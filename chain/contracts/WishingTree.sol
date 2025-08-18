// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract WishingTree {
    uint256 public _wishIdCounter = 0;

    struct Wish {
        uint256 id;
        address user;
        string content;
        bool isPublic;
        uint256 timestamp;
        uint256 unlockTime;
        uint256 blessings;
        uint256 totalBlessingAmount;
        bool isFulfilled;
        string evidenceHash;
    }

    struct Blessing {
        address blesser;
        uint256 amount;
        string message;
        uint256 timestamp;
    }

    mapping(uint256 => Wish) public wishes;
    mapping(uint256 => Blessing[]) public wishBlessings;
    mapping(address => uint256[]) public userWishes;
    mapping(address => uint256) public userPoints;

    event WishMade(
        uint256 indexed wishId,
        address indexed user,
        string content,
        bool isPublic,
        uint256 unlockTime
    );
    event WishBlessed(
        uint256 indexed withId,
        address indexed blesser,
        uint256 amount,
        string message
    );
    event WishFulfilled(
        uint256 indexed wishId,
        address indexed user,
        string evidenceHash
    );

    constructor() {}

    function makeWish(
        string memory content,
        bool isPublic,
        uint256 unlockDays
    ) external returns (uint256) {
        require(bytes(content).length > 0, "Content required");
        require(bytes(content).length <= 500, "Content too long");

        uint256 wishId = _wishIdCounter;
        _wishIdCounter++;

        uint256 unlockTime = unlockDays > 0
            ? block.timestamp + (unlockDays * 1 days)
            : block.timestamp;

        wishes[wishId] = Wish({
            id: wishId,
            user: msg.sender,
            content: content,
            isPublic: isPublic,
            timestamp: block.timestamp,
            unlockTime: unlockTime,
            blessings: 0,
            totalBlessingAmount: 0,
            isFulfilled: false,
            evidenceHash: ""
        });

        userWishes[msg.sender].push(wishId);
        userPoints[msg.sender] += 10;

        emit WishMade(wishId, msg.sender, content, isPublic, unlockTime);

        return wishId;
    }

    function blessWish(uint256 wishId, string memory message) external {
        require(wishId < _wishIdCounter, "Invalid wish ID");
        require(bytes(message).length <= 200, "Message too long");

        Wish storage wish = wishes[wishId];
        require(wish.user != address(0), "Wish does not exist");
        require(wish.user != msg.sender, "Cannot bless own wish");
        require(!wish.isFulfilled, "Wish already fulfilled");

        wishBlessings[wishId].push(
            Blessing({
                blesser: msg.sender,
                amount: 0,
                message: message,
                timestamp: block.timestamp
            })
        );

        wish.blessings++;
        userPoints[msg.sender] += 1;

        emit WishBlessed(wishId, msg.sender, 0, message);
    }

    function fulfillWish(uint256 wishId, string memory evidenceHash) external {
        require(wishId < _wishIdCounter, "Invalid wish ID");
        require(bytes(evidenceHash).length > 0, "Evidence required");

        Wish storage wish = wishes[wishId];
        require(wish.user == msg.sender, "Only wish owner can fulfill");
        require(!wish.isFulfilled, "Wish already fulfilled");
        require(block.timestamp >= wish.unlockTime, "Wish is still locked");

        wish.isFulfilled = true;
        wish.evidenceHash = evidenceHash;
        userPoints[msg.sender] += 50;

        emit WishFulfilled(wishId, msg.sender, evidenceHash);
    }

    function getWish(uint256 wishId) external view returns (Wish memory) {
        require(wishId < _wishIdCounter, "Invalid wish ID");
        return wishes[wishId];
    }

    function getUserWishes(
        address user
    ) external view returns (uint256[] memory) {
        return userWishes[user];
    }

    function getWishBlessings(
        uint256 wishId
    ) external view returns (Blessing[] memory) {
        return wishBlessings[wishId];
    }

    function getTotalWishes() external view returns (uint256) {
        return _wishIdCounter;
    }

    function getUserPoints(address user) external view returns (uint256) {
        return userPoints[user];
    }

    function getPublicWishes(
        uint256 offset,
        uint256 limit
    ) external view returns (Wish[] memory) {
        uint256 total = _wishIdCounter;
        if (offset >= total) return new Wish[](0);

        uint256 end = offset + limit;
        if (end > total) end = total;

        uint256 count = 0;
        for (uint256 i = offset; i < end; i++) {
            if (wishes[i].isPublic) {
                count++;
            }
        }

        Wish[] memory publicWishes = new Wish[](count);
        uint256 index = 0;
        for (uint256 i = offset; i < end; i++) {
            if (wishes[i].isPublic) {
                publicWishes[index] = wishes[i];
                index++;
            }
        }

        return publicWishes;
    }
}
