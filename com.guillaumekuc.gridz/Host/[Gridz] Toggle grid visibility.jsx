function sendEvent(type) {
	if (ExternalObject.PlugPlugExternalObject == undefined) 
	{
		ExternalObject.PlugPlugExternalObject = new ExternalObject("lib:PlugPlugExternalObject");
	}
    var event = new CSXSEvent();
    event.type = type;
    event.dispatch();
}

sendEvent('gridzVisibilityToggle');