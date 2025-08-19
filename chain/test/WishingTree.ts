import { time, loadFixture } from "@nomicfoundation/hardhat-toolbox-viem/network-helpers";
import { expect } from "chai";
import hre from "hardhat";
import { getAddress } from "viem";

describe("WishingTree", function () {
  // 部署合约的测试夹具
  async function deployWishingTreeFixture() {
    const [owner, user1, user2, user3] = await hre.viem.getWalletClients();
    const wishingTree = await hre.viem.deployContract("WishingTree");
    const publicClient = await hre.viem.getPublicClient();

    return {
      wishingTree,
      owner,
      user1,
      user2,
      user3,
      publicClient,
    };
  }

  describe("部署", function () {
    it("应该正确部署合约", async function () {
      const { wishingTree } = await loadFixture(deployWishingTreeFixture);
      expect(wishingTree.address).to.be.a("string");
    });

    it("初始愿望计数器应该为0", async function () {
      const { wishingTree } = await loadFixture(deployWishingTreeFixture);
      const totalWishes = await wishingTree.read._wishIdCounter();
      expect(totalWishes).to.equal(0n);
    });
  });

  describe("许愿功能", function () {
    it("应该允许用户创建愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      const wishContent = "我希望世界和平";
      const isPublic = true;
      const unlockDays = 7;

      const txHash = await wishingTree.write.makeWish([wishContent, isPublic, unlockDays], {
        account: user1.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      expect(receipt.status).to.equal("success");

      const totalWishes = await wishingTree.read._wishIdCounter();
      expect(totalWishes).to.equal(1n);
    });

    it("应该拒绝空内容的愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      await expect(
        wishingTree.write.makeWish(["", true, 7], { account: user1.account })
      ).to.be.rejectedWith("Content required");
    });

    it("应该拒绝过长的愿望内容", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);
      const longContent = "a".repeat(501);

      await expect(
        wishingTree.write.makeWish([longContent, true, 7], { account: user1.account })
      ).to.be.rejectedWith("Content too long");
    });

    it("应该正确设置愿望属性", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      const wishContent = "测试愿望";
      const isPublic = false;
      const unlockDays = 30;

      await wishingTree.write.makeWish([wishContent, isPublic, unlockDays], {
        account: user1.account,
      });

      const wish = await wishingTree.read.getWish([0n]);
      expect(wish.id).to.equal(0n); // id
      expect(wish.user.toLowerCase()).to.equal(user1.account.address.toLowerCase()); // user
      expect(wish.content).to.equal(wishContent); // content
      expect(wish.isPublic).to.equal(isPublic); // isPublic
      expect(wish.isFulfilled).to.equal(false); // isFulfilled
    });

    it("应该为用户增加积分", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      const initialPoints = await wishingTree.read.getUserPoints([user1.account.address]);
      expect(initialPoints).to.equal(0n);

      await wishingTree.write.makeWish(["测试愿望", true, 7], {
        account: user1.account,
      });

      const updatedPoints = await wishingTree.read.getUserPoints([user1.account.address]);
      expect(updatedPoints).to.equal(10n);
    });

    it("应该记录用户的愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      await wishingTree.write.makeWish(["愿望1", true, 7], { account: user1.account });
      await wishingTree.write.makeWish(["愿望2", false, 14], { account: user1.account });

      const userWishIds = await wishingTree.read.getUserWishes([user1.account.address]);
      expect(userWishIds).to.have.length(2);
      expect(userWishIds[0]).to.equal(0n);
      expect(userWishIds[1]).to.equal(1n);
    });
  });

  describe("祝福功能", function () {
    async function createWishWithBlessingFixture() {
      const fixture = await deployWishingTreeFixture();
      
      // 创建愿望
      await fixture.wishingTree.write.makeWish(["测试愿望", true, 0], {
        account: fixture.user1.account,
      });

      return fixture;
    }

    it("应该允许其他用户祝福愿望", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(createWishWithBlessingFixture);

      const txHash = await wishingTree.write.blessWish([0n, "祝你愿望成真！"], {
        account: user2.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      expect(receipt.status).to.equal("success");
    });

    it("应该拒绝用户祝福自己的愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(createWishWithBlessingFixture);

      await expect(
        wishingTree.write.blessWish([0n, "自己的祝福"], { account: user1.account })
      ).to.be.rejectedWith("Cannot bless own wish");
    });

    it("应该拒绝祝福已实现的愿望", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(createWishWithBlessingFixture);

      // 先实现愿望
      await wishingTree.write.fulfillWish([0n, "证据哈希"], {
        account: user1.account,
      });

      await expect(
        wishingTree.write.blessWish([0n, "祝福消息"], { account: user2.account })
      ).to.be.rejectedWith("Wish already fulfilled");
    });

    it("应该拒绝过长的祝福消息", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(createWishWithBlessingFixture);
      const longMessage = "a".repeat(201);

      await expect(
        wishingTree.write.blessWish([0n, longMessage], { account: user2.account })
      ).to.be.rejectedWith("Message too long");
    });

    it("应该正确记录祝福信息", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(createWishWithBlessingFixture);

      await wishingTree.write.blessWish([0n, "美好的祝福"], {
        account: user2.account,
      });

      const blessings = await wishingTree.read.getWishBlessings([0n]);
      expect(blessings).to.have.length(1);
      expect(blessings[0].blesser.toLowerCase()).to.equal(user2.account.address.toLowerCase());
      expect(blessings[0].amount).to.equal(0n); // amount
      expect(blessings[0].message).to.equal("美好的祝福");
    });

    it("应该增加祝福者的积分", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(createWishWithBlessingFixture);

      const initialPoints = await wishingTree.read.getUserPoints([user2.account.address]);
      expect(initialPoints).to.equal(0n);

      await wishingTree.write.blessWish([0n, "祝福消息"], {
        account: user2.account,
      });

      const updatedPoints = await wishingTree.read.getUserPoints([user2.account.address]);
      expect(updatedPoints).to.equal(1n);
    });
  });

  describe("实现愿望功能", function () {
    async function createLockedWishFixture() {
      const fixture = await deployWishingTreeFixture();
      
      // 创建7天后解锁的愿望
      await fixture.wishingTree.write.makeWish(["锁定愿望", true, 7], {
        account: fixture.user1.account,
      });

      return fixture;
    }

    it("应该允许愿望所有者实现愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      // 跳过7天
      await time.increase(7 * 24 * 60 * 60);

      const txHash = await wishingTree.write.fulfillWish([0n, "实现证据"], {
        account: user1.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      expect(receipt.status).to.equal("success");
    });

    it("应该拒绝非所有者实现愿望", async function () {
      const { wishingTree, user2 } = await loadFixture(createLockedWishFixture);

      await time.increase(7 * 24 * 60 * 60);

      await expect(
        wishingTree.write.fulfillWish([0n, "证据"], { account: user2.account })
      ).to.be.rejectedWith("Only wish owner can fulfill");
    });

    it("应该拒绝在解锁前实现愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      await expect(
        wishingTree.write.fulfillWish([0n, "证据"], { account: user1.account })
      ).to.be.rejectedWith("Wish is still locked");
    });

    it("应该拒绝实现已实现的愿望", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      await time.increase(7 * 24 * 60 * 60);

      await wishingTree.write.fulfillWish([0n, "证据"], {
        account: user1.account,
      });

      await expect(
        wishingTree.write.fulfillWish([0n, "新证据"], { account: user1.account })
      ).to.be.rejectedWith("Wish already fulfilled");
    });

    it("应该拒绝空证据哈希", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      await time.increase(7 * 24 * 60 * 60);

      await expect(
        wishingTree.write.fulfillWish([0n, ""], { account: user1.account })
      ).to.be.rejectedWith("Evidence required");
    });

    it("应该正确更新愿望状态", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      await time.increase(7 * 24 * 60 * 60);

      await wishingTree.write.fulfillWish([0n, "实现证据哈希"], {
        account: user1.account,
      });

      const wish = await wishingTree.read.getWish([0n]);
      expect(wish.isFulfilled).to.equal(true); // isFulfilled
      expect(wish.evidenceHash).to.equal("实现证据哈希"); // evidenceHash
    });

    it("应该为愿望所有者增加积分", async function () {
      const { wishingTree, user1 } = await loadFixture(createLockedWishFixture);

      const initialPoints = await wishingTree.read.getUserPoints([user1.account.address]);
      expect(initialPoints).to.equal(10n); // 创建愿望获得的积分

      await time.increase(7 * 24 * 60 * 60);

      await wishingTree.write.fulfillWish([0n, "证据"], {
        account: user1.account,
      });

      const updatedPoints = await wishingTree.read.getUserPoints([user1.account.address]);
      expect(updatedPoints).to.equal(60n); // 10 + 50
    });
  });

  describe("查询功能", function () {
    async function createMultipleWishesFixture() {
      const fixture = await deployWishingTreeFixture();
      
      // 创建多个愿望
      await fixture.wishingTree.write.makeWish(["公开愿望1", true, 0], {
        account: fixture.user1.account,
      });
      await fixture.wishingTree.write.makeWish(["私密愿望", false, 0], {
        account: fixture.user1.account,
      });
      await fixture.wishingTree.write.makeWish(["公开愿望2", true, 0], {
        account: fixture.user2.account,
      });

      return fixture;
    }

    it("应该正确获取愿望信息", async function () {
      const { wishingTree, user1 } = await loadFixture(createMultipleWishesFixture);

      const wish = await wishingTree.read.getWish([0n]);
      expect(wish.id).to.equal(0n);
      expect(wish.content).to.equal("公开愿望1");
      expect(wish.isPublic).to.equal(true);
    });

    it("应该正确获取公开愿望列表", async function () {
      const { wishingTree } = await loadFixture(createMultipleWishesFixture);

      const publicWishes = await wishingTree.read.getPublicWishes([0n, 10n]);
      expect(publicWishes).to.have.length(2);
      expect(publicWishes[0].content).to.equal("公开愿望1");
      expect(publicWishes[1].content).to.equal("公开愿望2");
    });

    it("应该支持分页查询", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      // 创建多个公开愿望
      for (let i = 0; i < 5; i++) {
        await wishingTree.write.makeWish([`愿望${i}`, true, 0], {
          account: user1.account,
        });
      }

      const firstPage = await wishingTree.read.getPublicWishes([0n, 3n]);
      const secondPage = await wishingTree.read.getPublicWishes([3n, 3n]);

      expect(firstPage).to.have.length(3);
      expect(secondPage).to.have.length(2);
    });

    it("应该返回空数组当偏移超出范围", async function () {
      const { wishingTree } = await loadFixture(createMultipleWishesFixture);

      const wishes = await wishingTree.read.getPublicWishes([100n, 10n]);
      expect(wishes).to.have.length(0);
    });
  });

  describe("事件测试", function () {
    it("应该在创建愿望时发出 WishMade 事件", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      const hash = await wishingTree.write.makeWish(["测试事件", true, 7], {
        account: user1.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const logs = await publicClient.getContractEvents({
        address: wishingTree.address,
        abi: wishingTree.abi,
        eventName: "WishMade",
        fromBlock: receipt.blockNumber,
        toBlock: receipt.blockNumber,
      });

      expect(logs).to.have.length(1);
      expect(logs[0].args.wishId).to.equal(0n);
      expect(logs[0].args.user.toLowerCase()).to.equal(user1.account.address.toLowerCase());
      expect(logs[0].args.content).to.equal("测试事件");
      expect(logs[0].args.isPublic).to.equal(true);
    });

    it("应该在祝福愿望时发出 WishBlessed 事件", async function () {
      const { wishingTree, user1, user2 } = await loadFixture(deployWishingTreeFixture);

      await wishingTree.write.makeWish(["测试祝福", true, 0], {
        account: user1.account,
      });

      const hash = await wishingTree.write.blessWish([0n, "祝福消息"], {
        account: user2.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const logs = await publicClient.getContractEvents({
        address: wishingTree.address,
        abi: wishingTree.abi,
        eventName: "WishBlessed",
        fromBlock: receipt.blockNumber,
        toBlock: receipt.blockNumber,
      });

      expect(logs).to.have.length(1);
      expect(logs[0].args.wishId).to.equal(0n);
      expect(logs[0].args.blesser.toLowerCase()).to.equal(user2.account.address.toLowerCase());
      expect(logs[0].args.message).to.equal("祝福消息");
    });

    it("应该在实现愿望时发出 WishFulfilled 事件", async function () {
      const { wishingTree, user1 } = await loadFixture(deployWishingTreeFixture);

      await wishingTree.write.makeWish(["测试实现", true, 0], {
        account: user1.account,
      });

      const hash = await wishingTree.write.fulfillWish([0n, "成功证据"], {
        account: user1.account,
      });

      const publicClient = await hre.viem.getPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const logs = await publicClient.getContractEvents({
        address: wishingTree.address,
        abi: wishingTree.abi,
        eventName: "WishFulfilled",
        fromBlock: receipt.blockNumber,
        toBlock: receipt.blockNumber,
      });

      expect(logs).to.have.length(1);
      expect(logs[0].args.wishId).to.equal(0n);
      expect(logs[0].args.user.toLowerCase()).to.equal(user1.account.address.toLowerCase());
      expect(logs[0].args.evidenceHash).to.equal("成功证据");
    });
  });
});