// Local models, pinned (docs/CURSOR-PARITY.md 2.4, 2.7; D18, D21; HK-63 weights): each file a model needs (its
// weights, its vocabulary, and its engine's module and WebAssembly) is pinned by the BLAKE3 label of its piece table,
// fetched in verified pieces from any source (agent-pieces.mjs), kept in the store by κ, and handed to the engine only
// when the weights word says run. The engine's module is imported from its own verified bytes and given its verified
// WebAssembly, so it fetches nothing itself. Licences were checked when the pins were made: bge-small-en-v1.5 MIT
// (BAAI, upstream 5c38ec7c; this ONNX int8 conversion Xenova ea104dac), onnxruntime-web 1.31.1 MIT (npm integrity
// sha512-5GeH+bWQ…, held when pinned).
import { ask } from "./agent-kernel.mjs";
import { openPieces } from "./agent-pieces.mjs";

const HF = "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/";
const NPM = ["https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/", "https://unpkg.com/onnxruntime-web@1.31.1/dist/"];
const PINS = {"model":{"label":"blake3:37f4ad34254cf9147bc9f14ef9b371e889f4729962af91d40667dea3c79a2efc","table":{"schema":"holospace/piece-table/1","name":"bge-small-en-v1.5/onnx/model_quantized.onnx","size":34014426,"piece":1048576,"pieces":["blake3:d7990422c86d488694c3164fead689a279c824682bf8722a73358840ecf7cd74","blake3:d31357b1e0f38ffdee187617573a0d6201a055e61b4875b738a4558787348fb4","blake3:750bea308516fbaf632dfb1972270bdfc0f8187c84d60ea0418895aefd594164","blake3:f2270c4b6fd4c37c598a0f1519d6ea1c78622ad46ce63f80a0399f8d73eeb59f","blake3:3520bd1c0524025943e0790a473482bbbc1b01d7711dd52bf3303f4a1c930b63","blake3:cd208d5d9bb499251eb397b6ff64a9b65edcd19a118207efc46bae5ae8cf7505","blake3:ac7c928d98edc293b6d8b851f4b85bc01c5cb46916e13f448b4f65b4328fcf08","blake3:8945bcef30dab1828b990b646f51c933213b9ac225ed5c3b5ae825fc9f25cfd2","blake3:afc8042010af02cfbf7292e0264cc80cd2e692bb6142cf2e8558faa944ebe317","blake3:ee0dfa2c1c0f01f1da2004cc1d0f23a63f15d978cbbd2d34211bcbfaea92b668","blake3:7d8c08f44f51400241aebcbe63f1fc2622db7abc560bd72e17e4e3bab37fefb3","blake3:a431b4250512d27194bb8a71a92c0de6e234d77f2ec7710444362244f81d4e88","blake3:5c857617770a8194c786f5ff6d895540f40c30bfba40f70959583cd88883b7de","blake3:c7bcee669acb369cb5956694cbb8e34cc34657ee68a5e03635d0965b22a4ae71","blake3:3ea1d9badd4425dd271d7c11871e582c0c745967cb3eb8ed8780e5ec098cf855","blake3:69684f273cb74094f1814f1de8c0e0042a53b889cc87fae81ad4331b41ee110a","blake3:690426b79ef71053f6147f415bc0147fd8305af799ea3cb944a3b05be2252496","blake3:8a4ceda14707a5f444345a7d71b65eee25df1ba331b59a2d68d0b32c309789eb","blake3:f5c6de00f912f4c744bc98f4e9d0c3f7ad4cf0ad25f730ac1612382fb67804fd","blake3:60e7e84ad17a957db0d6dfde1cda85d5abc7ad0e37e1eec235af71348dfb76c4","blake3:59b2e46a463d9340faa1ac34a6883283d040f30b75d081a8679eec307bc62f89","blake3:6eb7b5430eb128f12928ebba91a72286daa4fd1b758e656f588c47166a1428e4","blake3:0ee0a6d135bf31a2d371838cf7db2eba1aa89c9492d51dc1a795d2f2b1446057","blake3:84847647608753fdb079f7f4324909be49fe1d51f589908526d87ef371fda778","blake3:02b99a7f0b6b31dbbdc203e4e182199f81749b0abfae5ab17709a0fad95cba0e","blake3:93279a7762f770a69e7cc9d3ddaef02bde40f558686774bba2aa0900088c741a","blake3:f99805f850b250ea734abb1b1a9756491c85762dc83a100e1fe45a084d2a8071","blake3:8c968a751efa875e4ff9048c53d2023c79d051ab2e4eef865fd8d3262540c512","blake3:86bb0d2071e21b5ba51837cfeda120c43c83b69d8b0fafa1f0de4ac7d4a8cf63","blake3:4c8c948c764e9068cd6520ebec1c98c96743618c423fa7682754df99be89dc87","blake3:9de4f2a024aa27a75e23aa9a66aa06578500f2dd7e68d92f9136556450fb5ce5","blake3:5c900ff4d192e649d57acab132b1d0c0b1c01ab2767252d02fa42765f91d9726","blake3:69a0862ef51f49906793928a31b9d91e7b7679dd19bb9c06c1b5e34797557154"]}},"vocab":{"label":"blake3:7219cfa312a9900ea295bf98a5e6c18bc86c0f97a5496dc8eb53a7067b22a94f","table":{"schema":"holospace/piece-table/1","name":"bge-small-en-v1.5/vocab.txt","size":231508,"piece":1048576,"pieces":["blake3:29a772c92cf4b7bc8f4c52d801f03d36ad8528ef964f856dadc4c4e7cb14e451"]}},"bundle":{"label":"blake3:07f82b9932bc8cba75180665fcc6ca4746e7967ee26bd968a05b810422772ea1","table":{"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort.wasm.bundle.min.mjs","size":77024,"piece":1048576,"pieces":["blake3:8c94f81b87a092b49891f28f79a369054146a7881cb73d5b669f4c627de5f8bf"]}},"wasm":{"label":"blake3:f49c96569fce82fe02644d723a97656e2ef07c2e2b20fa2d8f62fed552634eb4","table":{"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort-wasm-simd-threaded.wasm","size":14848852,"piece":1048576,"pieces":["blake3:26b37259ec89e6c6f078e3fad075ee9c71d0a615c1dfb1337ca64a25acb060cb","blake3:61c261ebed66c1822625e0534a83775877e0bb34792f5831944c49565df426b2","blake3:a462abe9eabcd45039e8a4a04544f9503a92b6387f1ada7428d632c9a5bf5964","blake3:b4cc5e97e1dde1f143c055a882ed9189e6606b74424c3e84fef7d83f1fde2387","blake3:2c2fb7f576bb138121407d4c5f8448dc235fd8f607a199b2e47de865db0e5c06","blake3:a155afa57c05c63b2a2d7c6ba588ed7737e8699a7bc19d1c5d82e5ec603a9f48","blake3:8c0520f3a987d2de203e28a875d1f4d33e02ec49bb261a945437aae878252c7d","blake3:2eb83ad179b070e7d8b9f817c20dec693d693e119726d3d187a6ba8215347cce","blake3:60c60483734f0b84b7b6e3ab0cb9badab051b70087c3708abd8dac44753f8a6e","blake3:68a021968eaa7e26f93c200510e64b3f169280aaf411186b1e91dc038ffb4b70","blake3:d77e6a940e2292a56d5c49ff52711449234ddfc65e240e27187cc4d3b02dbeb2","blake3:4503efef10cc6d26207ea0a78d80f935b6e2f3190170ae564338e700e7dd5d8e","blake3:725d4f60d81940180263f25036fcf02891e801b0671efecea519b949518b9899","blake3:2516e51ba34e9a75b308caab99c7367e1b631ba2e7b1ab8273a20423a1d1fa27","blake3:d3eed9b5204a1d312871821538d213941414a3da9e6f8dd89af685b5a9b81bd1"]}}};

/** The embedding model for semantic search: its files, their sources (none trusted), what it costs to fetch. */
export const EMBEDDER = Object.freeze({
  name: "bge-small-en-v1.5", licence: "MIT", engine: "onnxruntime-web@1.31.1 (MIT)", dim: 384,
  files: {
    model: { ...PINS.model, sources: [`${HF}onnx/model_quantized.onnx`] },
    vocab: { ...PINS.vocab, sources: [`${HF}vocab.txt`] },
    bundle: { ...PINS.bundle, sources: NPM.map((b) => `${b}ort.wasm.bundle.min.mjs`) },
    wasm: { ...PINS.wasm, sources: NPM.map((b) => `${b}ort-wasm-simd-threaded.wasm`) },
    // The worker module its threads start from: used only where the page is isolated (D22).
    glue: { label: "blake3:98b1ec81abce263840327e0600825124def3766fbe4f36314aebb3e2ee95f1a3", table: {"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort-wasm-simd-threaded.mjs","size":24738,"piece":1048576,"pieces":["blake3:35bcee4e8bc322fa603febab419a2040258a65395e978d9c27388e98c0752d62"]}, sources: NPM.map((b) => `${b}ort-wasm-simd-threaded.mjs`) },
  },
});
/**
 * The same model on the GPU (WebGPU): onnxruntime-web's WebGPU build, pinned file by file as the other. Used where the
 * browser gives a WebGPU adapter; the WebAssembly build stays the baseline everywhere else.
 */
export const EMBEDDER_GPU = Object.freeze({
  ...EMBEDDER, engine: "onnxruntime-web@1.31.1 WebGPU (MIT)", providers: ["webgpu", "wasm"],
  files: {
    // fp16 on the GPU (66.7 MB): the int8 model's integer operators run on the CPU under WebGPU, measured no faster.
    model: { label: "blake3:34704b0458d94109baf618740614065c9d3962eec3ea5cea0dd97fae928f3b53", table: {"schema":"holospace/piece-table/1","name":"bge-small-en-v1.5/onnx/model_fp16.onnx","size":66749212,"piece":1048576,"pieces":["blake3:8ea9e6905df013987a62047b1bf5d35bef0e65cd695ea6219e809657eef441b4","blake3:881be68025c8784261d005a32b5c924636424f2d06603b7b5128fd0e9aecbca6","blake3:38a7b3a343ab059db9a20933aeb80639dc0c4cdaf5950d956bbf651a2efd81b8","blake3:beee159343cb62e4eec79951d225ae7932096f6f63f874eeab8dcd56d6489504","blake3:314c30866a41ae69faf07347c4c5c48506f7a473d23e5c21e7725362c9c5cc94","blake3:2cbec953484fd3168e3ecd70d538a0bc30d9e7d13a247dd0f6fe2a54d63c6541","blake3:5e7e1896686444445d092816b6a6c00257563a3a49c5d7751826e8c228bed8fb","blake3:a0a9705e7bfd173e8bf674b81d2d0e391b404f5cde1ac07f5da4f760211cd5fd","blake3:34d3600474c92179c0257baf827d7097d5d2f3c6c34222b3e3657df7e72a9be8","blake3:b0fa4c6d0777a65d5695b5004a1b3090beed5b94b875fe9d68ba819065190762","blake3:9629f0ae4b659cf0d9fec04900521d24eb80167aec635a737aa6a3ca2a21be6d","blake3:c450def76f861604457633f2be83e0dab56ba0c650a599ab66afc51517c35622","blake3:811b96cb43dfe0f345723093929d9f80ed698056a2506c889aa250c4c9235fe8","blake3:5e4fefd81d4a3d0ba9f656405161c8b18a18df3bee52ae63a8dd9a08bb2d2049","blake3:76dd0dff5fab2bd19a8563dba4144678c2a5edbffcdc8a533f4a8bdd8d1546ef","blake3:aac9e859fdb39c3a885cf9d3453834d383426c9cd74a5513ac3f566cd17c32e5","blake3:9172ac3fda1238fd7d01586e85be3c050ad08ce81e77040dfe1983da2fb5874f","blake3:c0600652d4f2564b6e447ce7fa67d5c649481b33361b1ee9e8c311170f7ecbcb","blake3:00e93ca3b8948a87ba6fdafffa5f063faf2bf4c934828e86311dd999303f8757","blake3:8f07e56caa0b889a8e1814efaf70104bac6297833846ef9422492fe3c72f915a","blake3:88e9e3e7a04d6c5b46dd2292ce85b866d90d304085d680a43e5b1d73142b15b0","blake3:11edee8e7d941610d69df9da9cd78a47d8ad0ea9dd01c35e38521efcf638c068","blake3:c6d6f8e5d4f474d1a5e24777f0d6541d2289894901af3bd80b5f00a0234259a2","blake3:d3f9966c4e340a1940d2d1f31570060e7b235d1f7a333d6390a4354a7560e304","blake3:848b91523181aaf1fd4ca939df9f1558931bc70d82c4a3f5181d3a5fad799716","blake3:98b69206153335a3f2f10ed6da6e6e37653e604b225c54af5f3d41733c4d2d19","blake3:11ab4eee4c1755c4e067e19807068f500ab7b89dd15dffde718e9f8e61d4bd25","blake3:97a1e0c391728337c3a57b9428bf54c0d3b67823aa2e0c18db46b3c69fc23bfd","blake3:78fe2822266e80ba0d69c0fe11e4c7e3317b72d27085287aee1b5daf44f0b30b","blake3:aa2bd8791f87e75e0ba7c297d5fddeb8b3cf590fbbd9c37840c416f68dd2f9c1","blake3:921eb142f36ce9dc7bc75fb294462ceb8656520749064dd20a1511e65d5fdb6c","blake3:f7b1bbe385e5986edc618267526fcd1124f1a415331efa56afaf2c65102d4a9a","blake3:998e67b6110f190108aa81773c09d3af4829052d9b83baf04990b4e0db4570e7","blake3:15869ccb151366edeb45d771e2f1f5551e2e2c6633c9bf472364c0b20eea06a8","blake3:d4b7d2df541987621cf204c8fb65ff1a9fa11e6f0b3c0a100a2e880555f5e8ef","blake3:42a7a953b6b17ce00c3d7f9d02c6d60b11bf324e7c0e30c7bf3a1ada6d4a0770","blake3:0d6ddacd4d4c529b818ccd841ccc094d95833e8d727ef63b0828c77888117d64","blake3:15052ea1a522a4ae8b947bbf92ad14683bb3f9b27c9d989a3a73073f85ae6acd","blake3:0af332f037981a25e649d4adb5563cb7f49b2f0110a6e1ab2af303192d72e0c7","blake3:de190805c16d5dcebe0395ace48ee30771e76fb73f3102b0ee48d47f065c3eb1","blake3:76c641c8bc91cb0559c7e62d4ad5348936bb07a86b155ccf3a1c531ed59a1f6e","blake3:c4e0238fadff5bb1b01148179cbb71f7e23bc9c4e4bf1a76627a85087f3f632a","blake3:840b481a77b3268e6f69ea951089982beb65e9711dd9df55712a0d2c1047f735","blake3:1fde5a549dd46bf64861ef73f2a33cebf8219bbfd890a459d117d1c5f3435c79","blake3:6dcc4e52dd0596b0441e3c61422ead0040ab009c4b8ec5b79cff5a37bccf7da4","blake3:f3657f7ff158a62968ea750f86ea8e8b865a2a8262232d5b29024338ab2872b6","blake3:9ac094988f21ace182983d86ccf8d7e873e892dacf89f3234e1ae9df17c9cc09","blake3:37900abc0ff000d04d2812ee34f5299e917cc2f49ab61d7d195d827d3db24339","blake3:96b5cb005c2c688f3fdf9ac3f1c9202a97a791042282eec067707c245f089638","blake3:355eb87d6415760f5b6221306335bde822f3031782597a8760eefb2535dc6fbb","blake3:48143ca2bd1d47307d9ce638a533a96aba8d36924ceb007b63547acc52872f91","blake3:7bd6cd813f5b8a860abc75beb9da2e3c5b976ae3ffa1c3dff406ed510f95748d","blake3:02574d8d5d649be91a6b505808aa147ba1996236c17ffe8010e882cfc17dfdb7","blake3:de5e630e1bdbca842ab68824202ce41a0e55d0dff7e2277930d5faae67a9ecbb","blake3:bfd65ff924be544606a7c621922a55964d4d7ce7f69f624de7ed1190c5084fe8","blake3:07a4bb934bcffb47615d1a1cbdd14c8d26cc7587ec14f141daed34ec55691a27","blake3:8dbc79072db80841b6d202dd3db67aa511e48cdfefc6efd59ea58bf1f3cb66b5","blake3:f9c1862b544571934277a4a5666739d9ae739e63a5a1e2cc2ecfff9661b6e27f","blake3:1ea0e95d068c98aa8c1ab1814ef42a3570ec5390b7fe2fe2861d3388a4e988bc","blake3:ae2ae7067924cc5e96cee007de24ce05bb81d289388f6c9c232be19e3f78fe79","blake3:9f2bbfd507cbb426838685074db1c2139f8dd0dab60463e37d47df0f378d6cc6","blake3:c8eb0051e8cd4dc1e0410c6f7505e1b55b1704021edc8a1dd2cd59e4cd405969","blake3:30f078ef925997555d2963991f23f0096c46b482f8833b2d62d4b939570686b4","blake3:338cc18b19ec5fc1b8dbb85eaab7d3462c3ea0dc4c933549841827ca9e5a344e"]}, sources: [`${HF}onnx/model_fp16.onnx`] },
    vocab: EMBEDDER.files.vocab,
    bundle: { label: "blake3:c2a308250b8fae08376a8860979354d2e1ea51d3cd618cd2b91d3e73389ef259", table: {"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort.webgpu.bundle.min.mjs","size":122491,"piece":1048576,"pieces":["blake3:c27f67c146a0a113e7d20cd82220c6e110f8da7b214e074123f120d3b2482ee5"]}, sources: NPM.map((b) => `${b}ort.webgpu.bundle.min.mjs`) },
    wasm: { label: "blake3:a39cab4ae97e0a0e43cfb8197c4ed06bca19a2188f5428f71ec4346497a5b294", table: {"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm","size":28747738,"piece":1048576,"pieces":["blake3:61fcb3db6561b3aa59ba3825817c233eddd50d834286637457c181338c7713e8","blake3:13fb9d492eb0466dcca166a75aad6845eb555b36484dd005d0adea6a498e103e","blake3:785546420496385bcaa050c5cf56f46a0940767ce88669fa3262ced5820c8410","blake3:5eb76d583552e76d1aa72a444c14ba147c848e4b6aaa3e4d392a581ea11d997a","blake3:20ebb849b2d63e1a8399d7d1720be9a3c17a2a1d24404b447fc3ec48b131994d","blake3:2c16ec06a106e991215293c1cc69742cc6cf8ac742e0d7e43fff0c4182bc0478","blake3:f2da49a1a31317bfd26e8385ffc0a3172d6b4a7119965a8a467828b22439137a","blake3:d673dad5c2a0d5e52ecf144a443e27741fbd3be457b7541f3669bf1cf7fc6e45","blake3:9cfb8b162b390ac4404a4fba67d0b8498cf9e70235ec7d1870930a03265b0e57","blake3:e13e97f6c83e463a5cb2d2483f05bac2cf7e642def07c2efa7a55db258bbb279","blake3:7643dd337d662cdaec0e96048663afe69917e65b003085d06043be564aa0e4af","blake3:d3e9da4de717c6ef15420f3ddea888a4a65b043b23438fcbb69f77550014776a","blake3:977063deb02a98857f58c3acde277dd18f66b6d13c0f45cd936f2570588fe8bc","blake3:e6446a9301da3b26e60ed216953ab5486d49b1f558fba8a773586321e18b0fa7","blake3:ac25301b93fb5cc7fa49edf0fe6ff8323a7426541da58178ad7f94464cb7aef4","blake3:1b4c02962b21978b140f459a9cac7cd111952b18ee9504270a1c0e0ede9b1038","blake3:026a61f2e238233a296a929207bd71f0c30df91b817b9db7603a0150c9663874","blake3:58f3e31588864b97cf947dfd63df6f18aeebd7c407f54efee3ae9c2abf4ebc56","blake3:19d341b5b59497bb74930a9ec431bbd4c8bbcb407e2cbb6e6b1a24bbcd61052c","blake3:86de5b20f18f26fd50086ca8517d052c53c2c307a660abe20aee9988383c226f","blake3:e463f0e9cb05dcfcfa7cbae2665e51d0c92ef3f53178019df1f03a90b31069ae","blake3:89eedafcbf857661342ace54a1685df55793691610696c8bd20f225a9c4dd376","blake3:2fb91ae943c6fe2e49723d0c0b2ae5a42bedab9b5c73f9b981ddf29f553801a2","blake3:b143117c12d1c114b42332a84d8804d19c68f7ac74d4a47d3a5adcb617b993e4","blake3:1d1e838fbd3b903c99b307e445d7f8dbb64deeacfce97a892dfe732c3f8dbd92","blake3:f64f271884ad19c9c8ff2be7da955d0a6f83796ab8ee392393c0af86bea1757d","blake3:aab3338018069116f5e2d4c84e633190a4d4116b008ed8b52800f5ce3369880a","blake3:e7e200ac0a40b3cf95646b4d597f0e95ab412c2f61b4a7dfb5234952414efa3c"]}, sources: NPM.map((b) => `${b}ort-wasm-simd-threaded.asyncify.wasm`) },
    glue: { label: "blake3:6da611a2ac175c11d80d9f1ed1caf37dceadc893af890640ad3006701ba139db", table: {"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs","size":53457,"piece":1048576,"pieces":["blake3:c7e19af13b40afe977422e967d580889149c2db63adf1f5baa5e5658407c1e00"]}, sources: NPM.map((b) => `${b}ort-wasm-simd-threaded.asyncify.mjs`) },
  },
});
/** Whether this browser gives a WebGPU adapter (the GPU path of the embedder and the local model). */
export const hasGpu = async () => Boolean(await globalThis.navigator?.gpu?.requestAdapter?.().catch(() => null));

/** Bytes to fetch for a model, all files (what the person is shown before saying yes). */
export const sizeOf = (m) => Object.values(m.files).reduce((n, f) => n + f.table.size, 0);

/** A module from its verified bytes: a blob: URL in a page, a data: URL elsewhere. */
async function importBytes(bytes) {
  if (typeof Blob !== "undefined" && typeof URL?.createObjectURL === "function" && typeof window !== "undefined") {
    const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
    try { return await import(url); } finally { URL.revokeObjectURL(url); }
  }
  let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return import(`data:text/javascript;base64,${btoa(s)}`);
}

/**
 * The pinned embedder, decided by the weights word: { answer, size, embedder? }. answer "ask": pieces are missing and
 * the person has not said yes (size is what would be fetched); "fetch" then "run": fetched, verified, run; "refuse":
 * a pin did not hold. `approval`: the person's yes to fetching. Nothing runs until every piece of every file is held.
 */
/** Threads for the embedder (D22): several only where the page is cross-origin isolated, else one. */
// WebKit is kept to one: threaded, onnxruntime-web stalled in Playwright's WebKit though the page was isolated, as
// wllama's threads did (2026-12-01).
const webkit = () => /AppleWebKit/.test(globalThis.navigator?.userAgent ?? "") && !/Chrome|Chromium|Edg|Firefox/.test(globalThis.navigator?.userAgent ?? "");
export const embedThreads = () => (globalThis.crossOriginIsolated === true && !webkit() ? Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1)) : 1);

export async function openPinnedEmbedder({ kernels, store, fetch = globalThis.fetch, approval = false, model = null, threads = embedThreads() }) {
  model ??= (await hasGpu()) ? EMBEDDER_GPU : EMBEDDER;
  const opened = {};
  let table = "pinned";
  for (const [k, f] of Object.entries(model.files)) {
    try { opened[k] = openPieces({ label: f.label, table: f.table, sources: f.sources, fetch, store }); } catch { table = "other"; }
  }
  const held = async (f) => (await Promise.all(f.table.pieces.map((p) => store.getBlob(p).then((b) => b !== null).catch(() => false)))).every(Boolean);
  const all = table === "pinned" && (await Promise.all(Object.values(model.files).map(held))).every(Boolean);
  const facts = (pieces) => ({ table, pieces, engine: table, licence: model.licence ? "checked" : "unknown", approval: approval ? "person" : "none" });
  let answer = await ask(kernels, "weights", facts(all ? "all" : "missing"));
  const size = all ? 0 : sizeOf(model);
  if (answer === "ask" || answer === "refuse" || answer === "invalid") return { answer, size };
  const bytes = {};
  for (const [k, o] of Object.entries(opened)) bytes[k] = await o.bytes(); // every piece admitted by its κ, or this throws
  if (answer === "fetch") answer = await ask(kernels, "weights", facts("all"));
  if (answer !== "run") return { answer, size };
  const { openEmbedder, ortEngine } = await import("./agent-embed.mjs");
  const ort = await importBytes(bytes.bundle);
  ort.env.wasm.wasmBinary = bytes.wasm.buffer.slice(bytes.wasm.byteOffset, bytes.wasm.byteOffset + bytes.wasm.byteLength);
  // With threads, each worker starts from the verified worker module and WebAssembly, by blob: address: nothing fetched.
  if (threads > 1 && bytes.glue && typeof URL?.createObjectURL === "function") {
    ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([bytes.glue], { type: "text/javascript" })), wasm: URL.createObjectURL(new Blob([bytes.wasm], { type: "application/wasm" })) };
  }
  const run = await ortEngine(ort, bytes.model, { threads, providers: model.providers ?? ["wasm"] });
  const embedder = openEmbedder({ run, vocabText: new TextDecoder().decode(bytes.vocab), model: model.files.model.label, dim: model.dim, batch: model.providers?.includes("webgpu") ? 64 : 16 });
  // A GPU path is used only if it ranks by meaning: a related pair above an unrelated one; else the CPU model.
  if (model.providers?.includes("webgpu")) {
    const [a, b, c] = await embedder.embed(["a move is legal only to an empty square", "where do we check that a move is legal", "render the settings page with a dark theme"]);
    const dot = (x, y) => x.reduce((n, v, k) => n + v * y[k], 0);
    if (!(dot(a, b) > dot(a, c) + 0.1) || !Number.isFinite(dot(a, b))) return openPinnedEmbedder({ kernels, store, fetch, approval, model: EMBEDDER, threads });
  }
  return { answer, size, engine: model.engine, embedder };
}
