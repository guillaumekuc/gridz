// Menu script (bind it to a shortcut): tells the Gridz panel to run its
// "gridzPrint" action.
(function () {
  if (ExternalObject.PlugPlugExternalObject == undefined) {
    ExternalObject.PlugPlugExternalObject = new ExternalObject('lib:PlugPlugExternalObject');
  }
  var event = new CSXSEvent();
  event.type = 'gridzPrint';
  event.dispatch();
}());
