// Menu script (bind it to a shortcut): tells the Gridz panel to run its
// "gridzVisibilityToggle" action.
(function () {
  if (ExternalObject.PlugPlugExternalObject == undefined) {
    ExternalObject.PlugPlugExternalObject = new ExternalObject('lib:PlugPlugExternalObject');
  }
  var event = new CSXSEvent();
  event.type = 'gridzVisibilityToggle';
  event.dispatch();
}());
