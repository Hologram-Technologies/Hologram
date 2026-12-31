Feature: holospace

  The Prism application in app/ of this folder: the Holospace fleet kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel, the runtime kernel and the agent kernel decide the rest; this kernel answers their words invalid.

  @HK-991 @build
  Scenario: A machine is admitted only when its processors, memory and disk fit the engine that would run it and this device: never more than one processor in the tab, never more processors than the device has, never memory over the engine's ceiling, never a disk over the storage budget; each refusal names what did not fit
    Given the model in app/src/HolospaceProfileProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with profile are answered by the fleet kernel, by HolospaceProfile

  @HK-992 @build
  Scenario: A machine's guest connects only to a name on its list, at a public address, on port 443, over TCP: never to an unlisted name, never into a private, loopback or link-local range, never on another port, never over UDP; each refusal names what was wrong
    Given the model in app/src/HolospaceOutboundProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with outbound are answered by the fleet kernel, by HolospaceOutbound

  @HK-993 @build
  Scenario: One more machine is added only while the count of machines, the memory of those awake and the origin's storage each have room for it; each refusal names the budget that is full
    Given the model in app/src/HolospaceQuotaProofs.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with quota are answered by the fleet kernel, by HolospaceQuota

  @HK-994 @build
  Scenario: A container image is fetched only from a listed registry and only by its digest; from the mirror whenever the mirror holds those bytes, else from the registry directly, else through the person's extension, else refused by name; never from an unlisted registry and never by a tag alone
    Given the model in app/src/HolospacePullProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with pull are answered by the fleet kernel, by HolospacePull

  @HK-995 @build
  Scenario: A container is admitted by default only when it does not ask to run privileged, to mount the node's disk, to join the node's namespaces or to add capabilities; any of those is admitted only when the pinned node image ships that workload or the person granted it by name; each refusal names what was asked
    Given the model in app/src/HolospaceWorkloadProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with workload are answered by the fleet kernel, by HolospaceWorkload

  @HK-996 @build
  Scenario: A workload goes to the person's own devices always, and to another person only with the person's approval and only as a recipe or as a snapshot of a machine built unattended from public images; memory of a machine a person used never goes to another person, approved or not
    Given the model in app/src/HolospaceShareProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with share are answered by the fleet kernel, by HolospaceShare

  @HK-997 @build
  Scenario: A machine joins a cluster only when both are the same person's, it was started from the pinned node image, and the place it asks for on the cluster's link is free: as the server only when the cluster has none, and as a node only when the cluster has its server.
    Given the model in app/src/HolospaceJoinProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with join are answered by the fleet kernel, by HolospaceJoin

  @HK-998 @build
  Scenario: A pool of nodes changes by one only within the bounds the person set: it grows only while the budgets have room, and it gives up only a node that is named, is not the cluster's server and runs no workload, except that a spot node is taken back, workloads or not, when the device is short of memory.
    Given the model in app/src/HolospaceScaleProofs.lex.tex
    When prism-code check proves its 10 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with scale are answered by the fleet kernel, by HolospaceScale

  @HK-999 @build
  Scenario: A machine's running state is kept only when the machine is the person's own, it is not a spot node, and the storage budget has room.
    Given the model in app/src/HolospaceSleepProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with sleep are answered by the fleet kernel, by HolospaceSleep

  @HK-1000 @build
  Scenario: A machine's size is chosen from the device: never more than the small size on a device with under 16 GB, few processors or short of memory, never more than the small size for a node, and the least for a node on a small or pressed device.
    Given the model in app/src/HolospaceSizeProofs.lex.tex
    When prism-code check proves its 13 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with size are answered by the fleet kernel, by HolospaceSize

  @HK-1041 @build
  Scenario: A volume is given to a machine only when both are the same person's, the machine is a node of the volume's cluster, and no machine holds the volume now.
    Given the model in app/src/HolospaceAttachProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with attach are answered by the fleet kernel, by HolospaceAttach

  @HK-1042 @build
  Scenario: A machine's processors are chosen from its size and the device: four only from a device with eight or more, eight only from sixteen or more, twelve only from twenty-four or more, never more than the engine is measured to hold, and what was not read is taken on the small side.
    Given the model in app/src/HolospaceCoresProofs.lex.tex
    When prism-code check proves its 20 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with cores are answered by the fleet kernel, by HolospaceCores

  @HK-1043 @build
  Scenario: An app's container is started only on a computer whose engine runs machines (a tab and a phone have none today), only from a specification the host holds and whose bytes match the address in the app's record, only when a person admitted the app with that address, only when the workload word and the pull word were both asked about the description and both let it go, only with root inside mapped to an ordinary user of the apps machine, only when every name it asks to reach is on the person's own list, and only while the apps machine has room; each refusal names the first of these that fails. This word decides a start. It does not confine a running container's network: that is the engine's outbound rule and the app words' forward.
    Given the model in app/src/HolospaceContainerProofs.lex.tex
    When prism-code check proves its 16 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with container are answered by the fleet kernel, by HolospaceContainer

  @HK-1069 @build
  Scenario: What a machine is given is read from the device's own numbers: over 2 GiB only up to a quarter of the device's memory, over 2 processors only as many as the device has, over 4 only where the engine is measured to hold them, at least 2 GiB and 2 processors for a machine a person uses, never more memory for being short of it, and what was not read is taken as nothing.
    Given the model in app/src/HolospaceMachineProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with machine are answered by the fleet kernel, by HolospaceMachine
