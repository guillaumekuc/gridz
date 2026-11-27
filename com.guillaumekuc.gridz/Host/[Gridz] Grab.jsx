// Menu script (bind it to a shortcut): tells the Gridz panel to run its
// "gridzGrab" action.
(function () {
  if (ExternalObject.PlugPlugExternalObject == undefined) {
    ExternalObject.PlugPlugExternalObject = new ExternalObject('lib:PlugPlugExternalObject');
  }
  var event = new CSXSEvent();
  event.type = 'gridzGrab';
  event.dispatch();
}());
