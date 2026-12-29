<?php

namespace Wexample\SymfonyTerminal;

use Wexample\SymfonyHelpers\Class\AbstractBundle;
use Wexample\SymfonyHelpers\Interface\LoaderBundleInterface;

/**
 * A terminal in a page: the screen, and the connection to whatever holds the
 * shell. Front-end only but for the check of its node dependencies: the shell
 * is a server's of its own, which PHP has no part in.
 */
class WexampleSymfonyTerminalBundle extends AbstractBundle implements LoaderBundleInterface
{
}
