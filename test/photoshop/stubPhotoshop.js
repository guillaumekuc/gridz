// Runs the Photoshop run script (out/run.jsx) in Node against the golden
// stub, plus what the harness itself needs from Photoshop: new and closed
// documents, paths listed in order, $.evalFile. A self-test of harness.jsx
// and scenarioSteps.js: every scenario must match without Photoshop.
const fileSystem = require('fs');
const virtualMachine = require('vm');
const photoshopStub = require('../golden/photoshopStub.js');

const INDEX_KEY = /^\d+$/;

function toPathItem(name, subPathInfos, items) {
  const pathItem = {
    name,
    subPathItems: subPathInfos.map((subPath) => ({
      pathPoints: subPath.entireSubPath.map((point) => ({
        anchor: point.anchor.slice(),
        rightDirection: (point.rightDirection || point.anchor).slice(),
      })),
    })),
    remove() {
      items.splice(items.indexOf(pathItem), 1);
    },
    select() {},
    deselect() {},
  };

  return pathItem;
}

// Photoshop's collection: by name, by index, with a length.
function createPathItems() {
  const items = [];
  const collection = {
    add(name, subPathInfos) {
      const pathItem = toPathItem(name, subPathInfos, items);
      items.push(pathItem);

      return pathItem;
    },
    getByName(name) {
      const pathItem = items.find((item) => item.name === name);
      if (!pathItem) {
        throw new Error(`no path ${name}`);
      }

      return pathItem;
    },
  };

  return new Proxy(collection, {
    get(target, key) {
      if (key === 'length') {
        return items.length;
      }

      return INDEX_KEY.test(String(key)) ? items[Number(key)] : target[key];
    },
  });
}

function createDocuments(app) {
  const documents = {
    length: 0,
    add(width, height, resolution) {
      const document = {
        width,
        height,
        resolution,
        resizeImage() {},
        pathItems: createPathItems(),
        layers: [],
        activeLayer: {},
        close() {
          documents.length -= 1;
        },
      };
      documents.length += 1;
      app.activeDocument = document;

      return document;
    },
  };

  return documents;
}

function runHarness(runFile) {
  const stub = photoshopStub.createPhotoshopStub({ width: 0, height: 0 });
  const context = virtualMachine.createContext(stub.globals);
  stub.globals.app.documents = createDocuments(stub.globals.app);
  Object.assign(context, {
    NewDocumentMode: { RGB: 'rgb' },
    SaveOptions: { DONOTSAVECHANGES: 'no' },
    File: function File(filePath) {
      this.fsName = filePath;
    },
    $: {
      global: context,
      evalFile(file) {
        virtualMachine.runInContext(fileSystem.readFileSync(file.fsName, 'utf8'), context);
      },
    },
  });
  const output = virtualMachine.runInContext(fileSystem.readFileSync(runFile, 'utf8'), context);

  return JSON.parse(output);
}

module.exports = { runHarness };
