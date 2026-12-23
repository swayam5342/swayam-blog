---
title: "rootpath: Five Ordinary Steps From a Linux Login to AWS Admin"
description: "How I built a read-only attack path mapper in Go that links sudo rules, SSH keys, instance roles and IAM policies into the route an attacker would take from a low-privileged Linux account to AWS admin."
date: 2026-12-23
tags: ["go", "security", "aws", "linux"]
featured: true
---

Most privilege escalation tools hand you a list. An attacker doesn't use a list; they use a route. [rootpath](https://github.com/swayam5342/rootpath) is my attempt to draw the route, including the part where it leaves the Linux host and carries on inside the AWS account behind it.

Tools like linPEAS are very good at finding single weaknesses on one machine: a loose sudo rule, a SUID binary, a world-writable cron script. What they leave to you is the joining up. Can the account I have reach the account that has the sudo rule? Does that key on this box open anything on the next one? And once I'm on a cloud instance, what can its role do in the account?

rootpath answers one question: *if an attacker gets this low-privileged account, how could they reach root or AWS admin?* It reads a host's configuration, reads an AWS account's IAM policies, joins them into one graph, and finds the cheapest route. It never runs an exploit or changes anything.

## The example

The repository ships a demo host, `testdata/lab`, called web-01, and a demo AWS account in `testdata/aws-lab.json`. The host is an ordinary web server with an `intern` account. Here is what rootpath prints when you ask where that account can get to:

```
$ rootpath analyze -from web-01/intern web-01.json aws-lab.json
web-01/intern -> 111111111111/admin  (5 steps, cost 2)
  1. user:web-01/intern -> group:web-01/(everyone)  [MemberOf, confirmed]
     why: every account
  2. group:web-01/(everyone) -> ec2:111111111111/i-0abc1234def567890  [OnInstance, confirmed]
     why: any process on web-01 can ask the metadata service at 169.254.169.254
          for the role credentials of i-0abc1234def567890
          (its ID is in /var/lib/cloud/data/instance-id)
     fix: Let only the users that need it reach 169.254.169.254 on web-01,
          for example with an iptables owner rule
  3. ec2:111111111111/i-0abc1234def567890 -> iam-role:111111111111/web-app  [HasRole, confirmed]
     why: the instance metadata service gives role credentials to code on
          i-0abc1234def567890 (web-01)
     att&ck: T1552.005
  4. iam-role:111111111111/web-app -> iam-role:111111111111/deploy  [CanAssume, confirmed]
     why: the trust policy of deploy trusts account 111111111111, and inline
          policy deploy-access of role web-app allows sts:AssumeRole on it
     att&ck: T1078.004
  5. iam-role:111111111111/deploy -> aws-admin:111111111111/admin  [IsAdmin, confirmed]
     why: managed policy AdministratorAccess attached to role deploy allows
          every action on every resource
```

Read it one step at a time and nothing looks alarming.

1. **The intern is an account on the host.** Every account can do what any process on the host can do, which rootpath models as a virtual group called `(everyone)`.
2. **Any process can reach the metadata service.** On EC2, `169.254.169.254` hands out temporary credentials for the instance's role. IMDSv2 makes a caller fetch a token first, which stops some SSRF attacks, but any local process can still fetch one. Unless a firewall rule limits who may connect, being on the host means holding the role.
3. **The instance has a role.** That's normal. The web app needs to read from S3 or a queue, and an instance role is the right way to give it credentials without baking keys into the image.
4. **The role may assume another role.** Also normal-looking: perhaps the app triggers deployments. The `deploy` role's trust policy trusts the whole account, which in AWS means "anyone in this account whose own policy allows `sts:AssumeRole` on me", and web-app's inline policy allows exactly that.
5. **The deploy role is an administrator.** Deployment roles often are, because narrowing them is tedious.

Each piece would pass a review on its own. The Linux admin sees a standard instance. The cloud team sees a deploy role used by the app that deploys. Nobody owns the chain, and the chain is what turns an intern login into full control of the account.

## A graph, not a list

The core of rootpath is small. Everything it finds becomes a directed edge, and every edge means the same thing: *an attacker holding From can get To*. A sudo rule is an edge from a user to the user it lets them become. Group membership is an edge from the user to the group. A readable private key is an edge from whoever can read it to the key, and another from the key to every account whose `authorized_keys` accepts it.

Nodes have IDs of the form `kind:host/name`, such as `user:web-01/intern` or `iam-role:111111111111/deploy`. Putting the host in the ID is what lets many hosts and an AWS account share one graph without names clashing. For AWS nodes, the "host" is the account ID.

Each edge also has a cost, which says how hard the step is rather than how long:

| Cost | Meaning |
| :--- | :--- |
| 0 | Already true, such as being in a group |
| 1 | Easy: works straight away |
| 5 | Needs the user's own password |
| +10 | Possible but not confirmed: something rootpath can't see may block it |

With costs in place, finding the route is Dijkstra's algorithm from the starting account to every target, where a target is a root account or AWS admin. Ties go to the route with fewer steps. The +10 matters most: three easy confirmed steps (cost 3) beat a single step that only might work (cost 11), so a guess never pushes a fact off the screen.

## Crossing from the host to the cloud

The step I most wanted to get right is number 2, where the route leaves the host. It needs two facts from two different places: which instance a host is, and what that instance's role can do.

The first comes from the host's own files. `rootpath collect` reads the instance ID from cloud-init's cache at `/var/lib/cloud/data/instance-id`, or from the DMI asset tag, and checks that it looks like `i-` followed by 8 or 17 hex digits. It doesn't ask the metadata service, because the collector makes no network calls on the host it scans. If a saved firewall file mentions `169.254.169.254`, the link is marked possible, since a rule might block it.

The second comes from `rootpath collect-aws`, which reads the account with read-only calls: `sts:GetCallerIdentity`, `iam:GetAccountAuthorizationDetails` (every user, group, role and policy, page by page), `organizations:DescribeOrganization`, and `ec2:DescribeInstances` in every region. The AWS managed `SecurityAudit` policy allows all of them.

When `analyze` loads a host's scan file next to the account's, it adds one edge from the host's `(everyone)` group to the EC2 node with the same instance ID. That one edge is what joins the Linux half of the graph to the AWS half.

## Reading IAM policies

The AWS half is more work than the Linux half, because IAM is a policy language rather than a list of permissions. rootpath evaluates the requests it cares about the way AWS does, in a simplified form:

- An explicit `Deny` beats any `Allow`.
- Actions and resources match with `*` and `?` wildcards, and `NotAction` and `NotResource` are handled.
- A statement with a `Condition` might not apply, so a step that relies on one is marked possible.
- A permissions boundary is evaluated too: if the boundary doesn't allow a step, the step is dropped.
- Service control policies can't be read from a member account. If the account belongs to an AWS Organization, every step that relies on IAM permissions is marked possible.

On top of "is this principal an administrator?" and "who may assume this role?", rootpath models five well-known escalations:

| Permission | What it gets you | ATT&CK |
| :--- | :--- | :--- |
| Attach or put a policy on yourself or your group, or `iam:CreatePolicyVersion` on your own policy | AWS admin | T1098.003 |
| `iam:CreateAccessKey` on another user | That user | T1098.001 |
| `iam:CreateLoginProfile` or `iam:UpdateLoginProfile` on another user | That user | T1098.001 |
| `iam:UpdateAssumeRolePolicy` on a role | That role | T1098.003 |
| `iam:PassRole` with `ec2:RunInstances`, or with Lambda create and invoke | A role that trusts EC2 or Lambda | T1078.004 |

## The same idea between hosts

Load a second host and the intern finds a different route, this time without leaving Linux:

```
$ rootpath analyze -from web-01/intern web-01.json db-01.json
web-01/intern -> db-01/root  (4 steps, cost 2)
  1. user:web-01/intern -> group:web-01/(everyone)  [MemberOf, confirmed]
  2. group:web-01/(everyone) -> file:web-01//home/dev/.ssh/id_ed25519  [CanRead, confirmed]
     why: everyone can read private key /home/dev/.ssh/id_ed25519 (SHA256:it4at/hW2m…)
  3. file:web-01//home/dev/.ssh/id_ed25519 -> user:db-01/deploy  [LogsInAs, confirmed]
     why: the key is in /home/deploy/.ssh/authorized_keys on db-01
  4. user:db-01/deploy -> user:db-01/root  [CanSudo, confirmed]
     why: sudo allows any command as root [/etc/sudoers]
```

The link between hosts is a fingerprint match. `collect` computes the same SHA-256 fingerprint that `ssh-keygen -l` prints for every private key it finds, and records every `authorized_keys` line. The scan file holds the path and the fingerprint, never the key itself, so it can be copied to the machine where you run `analyze` without carrying a secret with it.

## Which fix matters most

Every step carries a fix, but a list of fixes is a list again. The more useful question is which single change cuts off the most accounts. rootpath ranks the edges that, removed on their own, leave an account with no route at all to any target. Only edges on an account's cheapest route need checking, because an edge that cuts an account off must lie on every one of its routes.

For the demo AWS account, replacing `AdministratorAccess` on the deploy role is the best fix: it cuts off both web-app and deploy. For the intern, the answer is more sobering: there is no single fix. Close the metadata route and the readable SSH key still leads to db-01; remove the key and the AWS route is still there. Fixing the route you were shown isn't the same as cutting the account off, and I think that's the most useful thing the ranking says.

![The rootpath explorer with the route from web-01's intern account to AWS admin drawn in amber on the graph, and each step listed in the side panel with its evidence and fix.](/rootpath/explorer.png)

`rootpath ui` opens the same graph in a local explorer: search it, pick any two nodes for a route, and see the best fixes. It listens only on 127.0.0.1 and rejects requests addressed to any other host name, so a web page can't read it through DNS rebinding.

## Read-only is a design constraint

A tool that maps how to attack a machine shouldn't itself be a risk to that machine. A few rules shaped the code:

- **Never write.** `collect` prints to standard output and leaves saving the file to you. The AWS clients sit behind small interfaces, and a test fails if any method on them isn't named Get, List or Describe.
- **Never keep secrets.** Keys are recorded as a path and a fingerprint. No access keys, passwords or instance user data are read.
- **Never skip silently.** A sudoers include it can't follow or a federated trust it doesn't model produces a warning, so a missing route is never mistaken for a safe host.
- **Never overclaim.** If a step isn't certain, it's marked possible.

It's written in Go with only the standard library, except for the AWS SDK in `collect-aws`. Tests build fake filesystems in temporary folders, so they never need root or read the real host. Git can't store SUID bits or file owners, so the lab test sets them up itself, and it fails if any check has no case in the demo host.

## Limitations

- `collect-aws` has only been tested against fake AWS clients so far, not a real account.
- Sudo's "last matching rule wins" order isn't modelled, so a later, stricter rule can be missed.
- Whether one host can reach another over the network isn't checked; a matching key is taken as a route.
- It reads one AWS account at a time. Cross-account trust and federated principals produce warnings, and service control policies and resource policies aren't read.
- Only local accounts are read, not LDAP or SSSD.

## Try it

You need Go 1.25 and Linux or WSL. The demo scans only folders inside the repository, so nothing on your machine is read:

```sh
git clone https://github.com/swayam5342/rootpath
cd rootpath
go build -o rootpath .
./rootpath collect -root testdata/lab -host web-01 > web-01.json
./rootpath collect -root testdata/lab-db -host db-01 > db-01.json
./rootpath analyze -from web-01/intern web-01.json testdata/aws-lab.json
./rootpath ui web-01.json db-01.json testdata/aws-lab.json   # http://127.0.0.1:7474
```

Only run it on systems you own or have written permission to test.
