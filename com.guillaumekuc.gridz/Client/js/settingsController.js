csInterface= new CSInterface();

themeManager.init();

buttonsEventHandler();
numInputEventHandler();
txtInputEventHandler();

pickFolder = function()
{
	alert('test');
	var obj = csInterface.ShowOpenDialog(false, true, 'test', '','');
	alert(obj);
}

pickColor = function()
{
	csInterface.evalScript('alert("test");');
}
document.querySelector('#submit').addEventListener('click', pickFolder);

document.querySelector('#padName').addEventListener('click', pickColor);