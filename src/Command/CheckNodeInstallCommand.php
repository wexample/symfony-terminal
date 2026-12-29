<?php

namespace Wexample\SymfonyTerminal\Command;

use Wexample\SymfonyHelpers\Command\AbstractCheckNodeInstallCommand;
use Wexample\SymfonyTerminal\Traits\SymfonyTerminalBundleClassTrait;

class CheckNodeInstallCommand extends AbstractCheckNodeInstallCommand
{
    use SymfonyTerminalBundleClassTrait;
}
